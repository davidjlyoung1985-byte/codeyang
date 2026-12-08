import { execa } from 'execa';
import { checkPermission, getConfigGeneration } from '../permission/index.js';
import { requestConfirmation } from '../permission/confirmation.js';
import { auditLog } from '../utils/sessionStore.js';
import { checkRateLimit } from '../utils/rateLimiter.js';
import { Sandbox } from '../sandbox/index.js';
import { extractCommandSubjects } from './commandSubjects.js';
import type { ToolExecutionResult } from '../types.js';
import { config } from '../agent/config.js';

// User-customizable deny list from env var (comma-separated words)
const DENY_LIST = (process.env['CODEYANG_DENY_COMMANDS'] || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * Permission cache: avoids redundant async checkPermission calls within TTL.
 *
 * `generation` records which permission config produced the decision. A
 * `reloadPermissions()` bumps the generation and every entry from an older one
 * is ignored, so revoking a rule takes effect on the next command instead of
 * up to 5 seconds later.
 */
const permissionCache = new Map<string, { level: string; timestamp: number; generation: number }>();
const PERMISSION_CACHE_TTL = 5_000; // 5 seconds (short TTL to avoid stale cached permissions)
/** Hard cap so a long session cannot grow the cache without bound. */
const PERMISSION_CACHE_MAX = 512;

function cachePermission(subject: string, level: string): void {
  if (permissionCache.size >= PERMISSION_CACHE_MAX) {
    // Cheap eviction: drop the oldest insertion. The TTL is 5s, so a FIFO
    // eviction can only ever cost one extra async check.
    const oldest = permissionCache.keys().next();
    if (!oldest.done) permissionCache.delete(oldest.value);
  }
  permissionCache.set(subject, { level, timestamp: Date.now(), generation: getConfigGeneration() });
}

/**
 * Return the cached decision for `subject`, or `undefined` when it is missing,
 * expired, or was produced by a permission config that has since been reloaded.
 */
function readPermissionCache(subject: string): string | undefined {
  const cached = permissionCache.get(subject);
  if (!cached) return undefined;

  if (Date.now() - cached.timestamp >= PERMISSION_CACHE_TTL || cached.generation !== getConfigGeneration()) {
    permissionCache.delete(subject);
    return undefined;
  }
  return cached.level;
}

/** Combine two permission levels, keeping the most restrictive one. */
function worseLevel(a: string, b: string): string {
  const rank: Record<string, number> = { deny: 3, ask: 2, allow: 1 };
  return (rank[b] ?? 0) > (rank[a] ?? 0) ? b : a;
}

/**
 * Check if a command matches any deny-listed word.
 * Enhanced parsing to handle quotes, escapes, and obfuscation attempts.
 *
 * Exported for direct security testing without executing destructive commands.
 */
export function isDenied(command: string): boolean {
  // Normalize the command: remove quotes, collapse escapes, lowercase
  const normalized = command
    .replace(/['"\\]/g, '') // Remove quotes and backslashes
    .replace(/\s+/g, ' ') // Collapse whitespace
    .toLowerCase()
    .trim();

  // Split by shell metacharacters while preserving command structure
  const tokens = normalized.split(/[\s;|&`$()<>{}[\]]+/).filter(Boolean);

  for (const token of tokens) {
    for (const denied of DENY_LIST) {
      const deniedLower = denied.toLowerCase();

      // Exact match or prefix match (e.g., "rm" matches "rm", "rmdir")
      if (token === deniedLower || token.startsWith(deniedLower)) {
        return true;
      }

      // Substring match to catch obfuscation like "r""m" → "rm"
      if (token.includes(deniedLower)) {
        return true;
      }
    }
  }

  // Additional checks for suspicious command injection patterns
  // Note: rm -rf, $(), backticks, and { } are NOT blocked here because
  // they are legitimate shell syntax used in normal development.
  // The DENY_LIST above handles user-configured blocks.
  const suspiciousPatterns = [
    /curl.*\|\s*(sh|bash)/i, // curl | sh — remote code execution
    /wget.*\|\s*(sh|bash)/i, // wget | sh — remote code execution
    />\s*\/dev\/sd/i, // write to raw disk device
    /mkfs/i, // format filesystem
    // Fork bomb (`:(){ :|:& };:` / `bomb() { bomb | bomb & }; bomb`) is hard-blocked
    // because it matches no deny-list word and would otherwise run directly and
    // exhaust the host process table.
    /[A-Za-z_]\w*\s*\(\s*\)\s*\{\s*[^{}]*\|[^{}]*\s*&\s*\}/,
    /^\s*:\s*\(\s*\)\s*\{/,
  ];

  for (const pattern of suspiciousPatterns) {
    if (pattern.test(command)) {
      return true;
    }
  }

  return false;
}

/**
 * SECURITY: Sanitize command string before logging to prevent credential leakage
 *
 * Redacts common patterns for passwords, tokens, and API keys in command arguments
 */
function sanitizeForLogging(command: string): string {
  let sanitized = command;

  // Redact password arguments: -p password, --password=xxx, -u user:pass
  sanitized = sanitized.replace(/(-p\s+|--password[=\s]+)\S+/gi, '$1[REDACTED]');
  sanitized = sanitized.replace(/(-u\s+\S+:)\S+/gi, '$1[REDACTED]');

  // Redact environment variable assignments: VAR=secret
  sanitized = sanitized.replace(/\b(PASSWORD|TOKEN|SECRET|KEY|AUTH)=[^\s;|&]+/gi, '$1=[REDACTED]');

  // Redact API keys and tokens: sk-..., Bearer xxx, token=xxx
  sanitized = sanitized.replace(/\b(sk-[a-zA-Z0-9]{20,})/g, '[REDACTED_API_KEY]');
  sanitized = sanitized.replace(/\b(Bearer\s+)[^\s;|&]+/gi, '$1[REDACTED]');
  sanitized = sanitized.replace(/\b(token|apikey|api_key)=[^\s;|&]+/gi, '$1=[REDACTED]');

  // Redact Base64-encoded credentials (common in Authorization headers)
  sanitized = sanitized.replace(/\b([A-Za-z0-9+/]{40,}={0,2})\b/g, '[REDACTED_BASE64]');

  return sanitized;
}

/**
 * Maximum output size in bytes before truncation.
 * Prevents a single command from filling the LLM context window.
 * Configurable via CODEYANG_BASH_MAX_OUTPUT env var (default: 100 KB).
 */
const MAX_OUTPUT_BYTES = (() => {
  const raw = process.env['CODEYANG_BASH_MAX_OUTPUT'];
  if (raw === undefined) return 100 * 1024; // 100 KB
  const val = Number(raw);
  return Number.isNaN(val) || val < 1024 ? 100 * 1024 : val;
})();

/** Maximum lines to include before truncation (safety for line-oriented output). */
const MAX_OUTPUT_LINES = 1000;

/**
 * Truncate output if it exceeds limits, appending a summary of what was omitted.
 */
function truncateOutput(output: string, label: string): string {
  const totalBytes = Buffer.byteLength(output, 'utf-8');
  const lines = output.split('\n');
  const totalLines = lines.length;

  // Fast path: within limits
  if (totalBytes <= MAX_OUTPUT_BYTES && totalLines <= MAX_OUTPUT_LINES) {
    return output;
  }

  let truncated = false;

  // Truncate by lines first (preserves line integrity)
  if (totalLines > MAX_OUTPUT_LINES) {
    const keepHead = Math.floor(MAX_OUTPUT_LINES * 0.7); // 700 lines from start
    const keepTail = MAX_OUTPUT_LINES - keepHead; // 300 lines from end
    const head = lines.slice(0, keepHead);
    const tail = lines.slice(totalLines - keepTail);
    output = [...head, `... [${totalLines - keepHead - keepTail} lines omitted]`, ...tail].join('\n');
    truncated = true;
  }

  // Truncate by byte size (after line truncation, in case lines are very long)
  const newBytes = Buffer.byteLength(output, 'utf-8');
  if (newBytes > MAX_OUTPUT_BYTES) {
    const keepBytes = Math.floor(MAX_OUTPUT_BYTES * 0.8); // keep 80% at start
    const keepHead = output.slice(0, keepBytes);
    const omittedBytes = newBytes - keepBytes;
    output =
      keepHead +
      `\n... [${(omittedBytes / 1024).toFixed(1)} KB of ${label} omitted — ` +
      `output exceeds ${(MAX_OUTPUT_BYTES / 1024).toFixed(0)} KB limit]`;
    truncated = true;
  }

  if (truncated) {
    const finalBytes = Buffer.byteLength(output, 'utf-8');
    output +=
      `\n[${label}: ${(totalBytes / 1024).toFixed(1)} KB total, ` + `returned ${(finalBytes / 1024).toFixed(1)} KB]`;
  }

  return output;
}

/**
 * Execute a shell command with permission checks.
 *
 * Returns a plain string — that is the `ToolDefinition.execute` contract every
 * tool in this project shares (`Promise<string>`), and both the tool registry
 * and the agent's message formatter put this value straight into
 * `tool_result.content`. A structured `{ output, isError }` object here would
 * type-check nowhere and, worse, leak an object into the LLM payload.
 *
 * How failures are reported without a boolean:
 *   - Blocked commands throw (`[SAFETY]` / `[PERMISSION ...]`), which the
 *     executor turns into `is_error: true` for the model.
 *   - Non-zero exits are *not* thrown; the exit code is appended to the text
 *     (`exit code: N`) exactly where tests and the model look for it.
 *
 * @param timeoutSecs - Command timeout in seconds (default 60, was 30)
 *                      Increase via env: CODEYANG_BASH_TIMEOUT=120
 */
export async function executeBash(
  command: string,
  cwd?: string,
  timeoutSecs = parseInt(process.env.CODEYANG_BASH_TIMEOUT || '60', 10),
): Promise<string> {
  // Use config.cwd as default if no cwd is provided
  const workingDir = cwd || config.cwd;
  // Rate limit check first
  checkRateLimit('bash');

  // Security: always check deny list first (hard security boundary)
  if (isDenied(command)) {
    void auditLog({
      action: 'bash_denied',
      command: sanitizeForLogging(command), // SECURITY: Redact sensitive info
      cwd: workingDir,
      result: 'blocked_by_deny_list',
    });
    throw new Error(`[SAFETY] Command blocked by deny list.`);
  }

  // Check permission system for all commands.
  //
  // SECURITY: every subject is matched against the rules *in full*. An earlier
  // version split the command on whitespace and passed only the first word to
  // checkPermission(), so rules written against a whole command (`rm -rf*`,
  // `git push --force*`, `curl*|*sh`) never matched and those commands ran
  // without confirmation.
  let worstPermissionLevel = 'allow';
  /** Subjects the rules flagged as `ask`; resolved with the user after the loop. */
  const pendingAsks: { subject: string; reason?: string }[] = [];

  for (const subject of extractCommandSubjects(command)) {
    const cachedLevel = readPermissionCache(subject);
    if (cachedLevel !== undefined) {
      worstPermissionLevel = worseLevel(worstPermissionLevel, cachedLevel);
      if (cachedLevel === 'deny') {
        throw new Error(`[PERMISSION DENIED] This command is not permitted.`);
      }
      if (cachedLevel === 'ask') {
        pendingAsks.push({ subject });
      }
      continue;
    }

    const perm = await checkPermission('bash', subject);
    cachePermission(subject, perm.level);
    worstPermissionLevel = worseLevel(worstPermissionLevel, perm.level);

    if (perm.level === 'deny') {
      throw new Error(`[PERMISSION DENIED] ${perm.reason || 'This command is not permitted.'}`);
    }
    if (perm.level === 'ask') {
      pendingAsks.push({ subject, reason: perm.reason });
    }
  }

  // `ask` really asks. Denying instead would make it indistinguishable from
  // `deny`; allowing silently would be worse. Without a TTY the gate fails
  // closed, so piped/CI invocations still cannot auto-approve.
  for (const pending of pendingAsks) {
    const decision = await requestConfirmation({
      subject: `bash: ${pending.subject}`,
      reason: pending.reason,
    });
    if (decision === 'deny') {
      void auditLog({
        action: 'bash_denied_by_user',
        command: sanitizeForLogging(command),
        cwd: workingDir,
        result: 'rejected_at_confirmation',
      });
      throw new Error(
        `[PERMISSION REQUIRED] ${pending.reason || 'This operation needs user confirmation.'} ` +
          `The user did not approve it.`,
      );
    }
  }

  // ── Sandbox (L3)分流: 高危命令走沙箱隔离 ──
  // 检查是否需要沙箱执行
  const lastPermLevel = worstPermissionLevel;

  if (shouldUseSandbox(command, lastPermLevel)) {
    void auditLog({
      action: 'bash_sandboxed',
      command: sanitizeForLogging(command),
      cwd: workingDir,
      result: 'routed_to_sandbox',
    });
    return (await executeInSandbox(command, workingDir, timeoutSecs)).output;
  }

  return (await executeDirect(command, workingDir, timeoutSecs)).output;
}

/**
 * Check if a command should be executed in the sandbox (isolated process).
 *
 * Sandbox is used for commands that could be destructive or require isolation:
 *   - sudo, rm -rf (destructive system commands)
 *   - curl | sh, wget | sh (remote code execution)
 *   - docker, systemctl (system-level operations)
 *   - scripts (python, node) when run with user-provided input
 *
 * Exported for direct security testing without executing destructive commands.
 */
export function shouldUseSandbox(command: string, permissionLevel: string): boolean {
  if (permissionLevel === 'deny') return false; // Already blocked, no need for sandbox

  const cmd = command.toLowerCase().trim();

  // Sandbox destructive patterns
  const sandboxPatterns = [
    /^sudo /,
    /\brm\s+-rf\b/,
    /\bcurl\b.*\|\s*(sh|bash)\b/,
    /\bwget\b.*\|\s*(sh|bash)\b/,
    /^docker\s/,
    /^systemctl\s/,
    /^service\s/,
    /^systemctl/,
    /^pkexec/,
    /^chmod\s+777/,
    /^chown\s/,
    /^dd\s/,
    /^mkfs/,
    /^fdisk/,
    /^parted/,
    /^kill\s+-9/,
    /:(\\|\/)rm\s+-rf/i, // npm/pip style :rm -rf
    /\| sudo /,
  ];

  for (const pattern of sandboxPatterns) {
    if (pattern.test(cmd)) {
      return true;
    }
  }

  return false;
}

/**
 * Execute a command in a sandboxed process for isolation.
 * Falls back to direct execa if sandbox fails to initialize.
 */
async function executeInSandbox(command: string, cwd?: string, timeoutSecs = 30): Promise<ToolExecutionResult> {
  const workingDir = cwd || config.cwd;
  try {
    const sandbox = new Sandbox({
      timeoutMs: timeoutSecs * 1000,
      cleanupTempDir: true,
      blockNetwork: process.env['CODEYANG_SANDBOX_BLOCK_NETWORK'] === 'true',
    });

    const result = await sandbox.run('bash', ['-c', command], {
      cwd: workingDir,
      timeoutMs: timeoutSecs * 1000,
      env: process.env as Record<string, string>,
    });

    // Sandbox ran successfully
    if (result.success) {
      return { output: result.stdout || '(sandbox: no output)', isError: false };
    }

    // Sandbox timed out or had an error
    let output = '';
    if (result.stdout) output += result.stdout + '\n';
    if (result.stderr) output += result.stderr + '\n';
    if (result.timedOut) output += '\n[Command timed out in sandbox]\n';
    output += `exit code: ${result.exitCode}`;
    return { output, isError: true };
  } catch (err) {
    // Sandbox unavailable — fall back to direct execa
    const errorMsg = err instanceof Error ? err.message : String(err);
    void auditLog({
      action: 'sandbox_fallback',
      command: sanitizeForLogging(command),
      cwd: workingDir,
      result: `Sandbox failed: ${errorMsg}`,
    });
    return executeDirect(command, workingDir, timeoutSecs);
  }
}

/**
 * Execute a command directly via execa (non-sandboxed).
 */
async function executeDirect(command: string, cwd?: string, timeoutSecs = 30): Promise<ToolExecutionResult> {
  const workingDir = cwd || config.cwd;
  const isWin = process.platform === 'win32';
  const result = isWin
    ? await execa('cmd.exe', ['/c', command], {
        cwd: workingDir,
        timeout: timeoutSecs * 1000,
        reject: false,
        env: { ...process.env, CI: undefined },
      })
    : await execa('bash', ['-c', command], {
        cwd: workingDir,
        timeout: timeoutSecs * 1000,
        reject: false,
        env: { ...process.env, CI: undefined },
      });

  const rawStdout = result.stdout?.trim() || '';
  const rawStderr = result.stderr?.trim() || '';
  const label = `stdout of \`${command.slice(0, 80)}${command.length > 80 ? '…' : ''}\``;

  const stdout = rawStdout ? truncateOutput(rawStdout, label) : '';
  const stderr = rawStderr
    ? truncateOutput(rawStderr, `stderr of \`${command.slice(0, 80)}${command.length > 80 ? '…' : ''}\``)
    : '';

  if (result.exitCode === 0) {
    const output = stdout || '(no output)';
    return { output: stderr ? `${output}\n\n(stderr):\n${stderr}` : output, isError: false };
  }

  const parts: string[] = [];
  if (stdout) parts.push(`stdout:\n${stdout}`);
  if (stderr) parts.push(`stderr:\n${stderr}`);
  parts.push(`exit code: ${result.exitCode}`);

  // Non-zero exit means the command failed (failed tests, missing file, ...).
  // Report it so the model sees is_error and acts on the output.
  return { output: parts.join('\n\n'), isError: true };
}

/** Clear permission cache (for testing) */
export function clearPermissionCache(): void {
  permissionCache.clear();
}
