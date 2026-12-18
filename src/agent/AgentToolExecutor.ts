/**
 * AgentToolExecutor — manages tool caching, deduplication (pending reads),
 * tool batch execution, and RL outcome recording for the Agent.
 */
import type { ToolResult } from '../types.js';
import type { AgentCallbacks } from './Agent.js';
import { getTool } from '../tools/registry.js';
import { recordToolOutcome } from '../tools/rl-weighter.js';
import { cacheKey } from './AgentUtils.js';
import { Tracer } from '../tracing/index.js';
import { ReflexionEngine } from '../experimental/reflexion/ReflexionEngine.js';
import { IntelligentCache } from '../performance/IntelligentCache.js';
import { ConcurrencyLimiter } from '../performance/ConcurrencyLimiter.js';
import { logger } from '../utils/logger.js';
import { checkPermission } from '../permission/index.js';
import { envBoolOr } from '../config/envReader.js';
import { requestConfirmation } from '../permission/confirmation.js';
import { categoryOf, gitSubject, permissionSubject } from '../permission/tool-categories.js';
import { recordToolExecution } from '../metrics/index.js';
import { ErrorCode, wrapError } from '../errors/index.js';
import { envIntOr } from '../config/envReader.js';

/**
 * Classify a tool failure and produce the message handed back to the LLM.
 *
 * The raw error text is preserved (callers and tests rely on it), but the error
 * is routed through `CodeYangError` so that the failure carries a stable
 * `ErrorCode` plus a retry policy. Retryable failures say so explicitly, which
 * lets the agent retry instead of giving up after one bad turn.
 */
function describeToolError(toolName: string, err: unknown): { message: string; retryable: boolean; code: ErrorCode } {
  const original = err instanceof Error ? err : new Error(String(err));
  const wrapped = wrapError(original, { operation: 'tool.execute', tool: toolName });

  let message = original.message;
  if (wrapped.recovery.canRetry) {
    message += `\n[${wrapped.code}] This failure looks transient (retryable, up to ${wrapped.recovery.maxRetries} attempt(s)).`;
  }
  return { message, retryable: wrapped.recovery.canRetry, code: wrapped.code };
}

/**
 * Enforce permission rules for a tool call.
 *
 * Returns an error message when the call must not proceed, or `null` to allow it.
 * `deny` blocks outright; `ask` fails closed with actionable guidance, matching
 * the existing Bash semantics (the agent must surface it to the user rather than
 * silently performing a destructive action).
 */
async function checkToolPermission(toolName: string, input: Record<string, unknown>): Promise<string | null> {
  const category = categoryOf(toolName);
  if (!category) return null;

  const subject = toolName.startsWith('Git') ? gitSubject(toolName, input) : permissionSubject(toolName, input);
  if (!subject) return null;

  let result: { level: 'allow' | 'deny' | 'ask'; reason?: string };
  try {
    result = await checkPermission(category, subject);
  } catch (err) {
    // A broken permissions.json must not silently widen access.
    logger.warn(`[permission] check failed for ${toolName}, denying:`, err);
    return `[PERMISSION DENIED] Could not evaluate permission rules for ${toolName}.`;
  }

  if (result.level === 'deny') {
    return `[PERMISSION DENIED] ${result.reason || `${toolName} is not permitted on ${subject}`}`;
  }
  if (result.level === 'ask') {
    // Ask the user instead of failing closed outright — that is what the level
    // means. requestConfirmation() denies when there is no TTY, so the
    // non-interactive path still behaves like the old fail-closed default.
    const decision = await requestConfirmation({
      subject: `${toolName}: ${subject}`,
      reason: result.reason,
    });
    if (decision !== 'deny') return null;
    return (
      `[PERMISSION REQUIRED] ${result.reason || `${toolName} on ${subject} needs confirmation`}. ` +
      `The user did not approve it. Ask them to approve, or set an explicit allow rule in ~/.codeyang/permissions.json.`
    );
  }
  return null;
}

// ── Defaults ───────────────────────────────────────────────

const CACHE_TTL_MS = 30_000;
const MAX_CACHE_SIZE = 200;

/**
 * Parallel tool executions allowed at once within a single batch.
 *
 * Models routinely emit 10–20 tool calls in one turn. Unbounded `Promise.all`
 * turned that into 20 simultaneous process spawns (Bash/PowerShell) plus
 * 20 file reads, which on Windows starves the threadpool and makes wall-clock
 * timeouts look like tool failures. The limit is a ceiling, not a target: a
 * batch smaller than this still runs fully parallel.
 */
const MAX_CONCURRENT_TOOLS = envIntOr('CODEYANG_MAX_CONCURRENT_TOOLS', 8);

/** A content block representing a tool use request. */
export type AssistantToolUseBlock = {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
};

/** A content block representing a tool result. */
export type ToolResultBlock = {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error: boolean;
};

// ── Tool execution info for callbacks ──────────────────────

export interface ToolExecution {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export class AgentToolExecutor {
  /**
   * Tool result cache for Read/Glob.
   *
   * Uses the shared `IntelligentCache` (LRU + per-entry TTL + hit statistics)
   * instead of the previous hand-rolled `Map` + sort-on-insert eviction, which
   * paid O(n log n) on every cache write and had no way to report hit rate.
   */
  private toolCache = new IntelligentCache<string>({
    maxSize: MAX_CACHE_SIZE,
    defaultTTL: CACHE_TTL_MS,
  });

  /** Caps simultaneous tool executions per batch (see MAX_CONCURRENT_TOOLS). */
  private toolLimiter = new ConcurrencyLimiter({
    maxConcurrency: MAX_CONCURRENT_TOOLS,
    queueSize: 0, // never reject work the model asked for; just slow it down
  });

  // Pending reads: deduplicate concurrent Read/Glob calls for the same key
  private pendingReads = new Map<string, Promise<string>>();

  // Per-tool usage statistics
  private toolStats = new Map<string, { calls: number; totalMs: number; errors: number }>();

  // Reflexion engine (for recording failures)
  private reflexionEngine: ReflexionEngine;

  constructor(reflexionEngine: ReflexionEngine) {
    this.reflexionEngine = reflexionEngine;
  }

  /** Invalidate tool cache. If filePath given, only invalidate entries referencing that path. */
  invalidateCache(filePath?: string): void {
    if (!filePath) {
      this.toolCache.clear();
      return;
    }
    // Cache keys are `ToolName:{json args}`, so a path match is a substring
    // match. Escaping is required because Windows paths contain `\` and `.`.
    const escaped = filePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    this.toolCache.invalidatePattern(new RegExp(escaped));
  }

  /** Record a tool call for usage statistics, RL weighting, and `/metrics`. */
  recordToolCall(name: string, ms: number, isError: boolean): void {
    const s = this.toolStats.get(name) || { calls: 0, totalMs: 0, errors: 0 };
    s.calls++;
    s.totalMs += ms;
    if (isError) s.errors++;
    this.toolStats.set(name, s);

    // Canonical performance store, read back by the `/metrics` command.
    recordToolExecution(name, ms, !isError);

    recordToolOutcome(name, !isError, ms, isError ? `Error in ${name}` : undefined).catch((err) =>
      logger.warn('[RL] Failed to record tool outcome:', err instanceof Error ? err.message : err),
    );
  }

  /** Get per-tool usage statistics. */
  getToolStats(): ReadonlyMap<string, { calls: number; totalMs: number; errors: number }> {
    return this.toolStats;
  }

  /**
   * Drop per-session tool statistics.
   *
   * Called by `Agent.reset()` (`/clear`). Without this the previous session's
   * counts leak into the next one, so `getToolStats()` kept reporting tools
   * that had not been used since the reset.
   */
  resetStats(): void {
    this.toolStats.clear();
    this.toolCache.clear();
    this.pendingReads.clear();
  }

  // ── Tool batch execution ─────────────────────────────────

  /**
   * Execute a batch of tool calls. Question tool runs first (blocking, user input).
   * All other tools run in parallel.
   */
  async executeToolBatch(
    toolCalls: Array<{ id: string; name: string; input: Record<string, unknown> }>,
    signal: AbortSignal,
    cbs: AgentCallbacks,
    traceId: string,
    tracer: Tracer,
    setQuestionResolve: (resolve: ((answer: string) => void) | null) => void,
  ): Promise<{ results: ToolResult[]; ids: string[] }> {
    const toolResults: ToolResult[] = [];
    const toolResultIds: string[] = [];
    cbs.onToolBatch?.(toolCalls.length);

    // 1) Handle Question tool first (blocking — waits for user input)
    for (let i = 0; i < toolCalls.length; i++) {
      const tc = toolCalls[i];
      toolResultIds[i] = tc.id;
      if (tc.name === 'Question') {
        if (signal.aborted) {
          toolResults[i] = {
            toolUseId: tc.id,
            toolName: tc.name,
            input: tc.input,
            output: 'Cancelled by user',
            isError: true,
          };
          continue;
        }
        const t0 = Date.now();
        const q = String(tc.input['question'] ?? '');
        const options = Array.isArray(tc.input['options'])
          ? (tc.input['options'] as Array<{ label: string; description: string }>)
          : undefined;
        cbs.onQuestion?.(q, options);
        const answer = await new Promise<string>((resolve) => {
          setQuestionResolve(resolve);
        });
        this.recordToolCall(tc.name, Date.now() - t0, false);
        toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output: answer, isError: false };
      }
    }

    // 2) Execute non-Question tools in parallel
    await Promise.all(
      toolCalls.map(async (tc, i) => {
        if (tc.name === 'Question') return;
        if (signal.aborted) {
          toolResults[i] = {
            toolUseId: tc.id,
            toolName: tc.name,
            input: tc.input,
            output: 'Cancelled by user',
            isError: true,
          };
          return;
        }

        try {
          toolResultIds[i] = tc.id;
          const tool = getTool(tc.name);
          if (!tool) {
            const msg = `[${ErrorCode.TOOL_NOT_FOUND}] Unknown tool: ${tc.name}. Call the tools available in your context, or ask the user to enable an MCP server that provides it.`;
            toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output: msg, isError: true };
            cbs.onToolResult?.(tc.name, msg, true);
            this.recordToolCall(tc.name, 0, true);
            return;
          }

          // Permission gate — enforced here rather than inside individual tools,
          // so `file` and `network` rules actually apply (they were previously
          // declared but never checked; only Bash/PowerShell checked 'bash').
          const denied = await checkToolPermission(tc.name, tc.input);
          if (denied) {
            toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output: denied, isError: true };
            cbs.onToolResult?.(tc.name, denied, true);
            this.recordToolCall(tc.name, 0, true);
            return;
          }

          cbs.onToolStart?.(tc.name, tc.input);

          // Check cache for Read/Glob (TTL is handled inside the cache)
          const cacheable = tc.name === 'Read' || tc.name === 'Glob';
          const ck = cacheable ? cacheKey(tc.name, tc.input) : undefined;
          if (ck) {
            const cached = this.toolCache.get(ck);
            if (cached !== null) {
              toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output: cached, isError: false };
              // Served from cache: a real call, but ~0ms of work.
              this.recordToolCall(tc.name, 0, false);
              return;
            }
            // Deduplicate concurrent reads
            const pending = this.pendingReads.get(ck);
            if (pending) {
              try {
                const output = await pending;
                toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output, isError: false };
                cbs.onToolResult?.(tc.name, output, false);
                this.recordToolCall(tc.name, 0, false);
                return;
              } catch (err) {
                if (envBoolOr('CODEYANG_DEBUG', false)) {
                  logger.warn(`[AgentToolExecutor] Pending read failed for ${tc.name}, retrying:`, err);
                }
              }
            }
          }

          const t0 = Date.now();
          await tracer.traceAsync(traceId, `tool.${tc.name}`, 'tool', async (span) => {
            span.tags.toolName = tc.name;
            span.tags.relatedId = JSON.stringify(tc.input).slice(0, 100);

            try {
              const executePromise = tool.execute(tc.input);
              if (ck) this.pendingReads.set(ck, executePromise);
              // Bound the number of tool executions in flight. The limiter queues
              // rather than rejects, so nothing the model asked for is dropped.
              const output = await this.toolLimiter.execute(() => executePromise);
              this.recordToolCall(tc.name, Date.now() - t0, false);
              toolResults[i] = { toolUseId: tc.id, toolName: tc.name, input: tc.input, output, isError: false };
              cbs.onToolResult?.(tc.name, output, false);
              if (ck) {
                this.toolCache.set(ck, output);
                this.pendingReads.delete(ck);
              }
              if (tc.name === 'Write' || tc.name === 'Edit') {
                const writtenPath = String((tc.input as Record<string, unknown>)['filePath'] ?? '');
                this.invalidateCache(writtenPath || undefined);
              }
              span.status = 'ok';
            } catch (err) {
              const { message: errorMsg, retryable, code } = describeToolError(tc.name, err);
              this.recordToolCall(tc.name, Date.now() - t0, true);
              toolResults[i] = {
                toolUseId: tc.id,
                toolName: tc.name,
                input: tc.input,
                output: errorMsg,
                isError: true,
              };
              cbs.onToolResult?.(tc.name, errorMsg, true);
              if (ck) this.pendingReads.delete(ck);
              span.status = 'error';
              span.error = errorMsg.slice(0, 200);
              span.tags.errorCode = code;
              span.tags.retryable = retryable;

              // Reflexion: record tool execution failure
              this.reflexionEngine.recordExecution({
                task: tc.name,
                toolCalls: [{ id: tc.id, name: tc.name, args: tc.input }],
                results: [{ toolUseId: tc.id, toolName: tc.name, input: tc.input, output: errorMsg, isError: true }],
                success: false,
                errorMessage: errorMsg.slice(0, 200),
                durationMs: Date.now() - t0,
                timestamp: Date.now(),
              });
            }
          });
        } catch (err) {
          const { message: errMsg } = describeToolError(tc.name, err);
          this.recordToolCall(tc.name, 0, true);
          toolResults[i] = {
            toolUseId: tc.id,
            toolName: tc.name,
            input: tc.input,
            output: `Unexpected error in tool executor: ${errMsg}`,
            isError: true,
          };
          toolResultIds[i] = tc.id;

          this.reflexionEngine.recordExecution({
            task: tc.name,
            toolCalls: [{ id: tc.id, name: tc.name, args: tc.input }],
            results: [{ toolUseId: tc.id, toolName: tc.name, input: tc.input, output: errMsg, isError: true }],
            success: false,
            errorMessage: errMsg.slice(0, 200),
            durationMs: 0,
            timestamp: Date.now(),
          });
        }
      }),
    );

    return { results: toolResults, ids: toolResultIds };
  }
}
