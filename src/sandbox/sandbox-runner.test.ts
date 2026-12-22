import { describe, it, expect } from 'vitest';
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface SandboxResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  timedOut: boolean;
}

describe('sandbox-runner', () => {
  const runnerPath = join(__dirname, 'sandbox-runner.ts');

  /**
   * Fork the runner and wait for its result message.
   *
   * The fallbacks below are what make this stable, and each one exists for a
   * reason that bit us in CI:
   *
   *  - `close`, not `exit`, is the fallback trigger. `exit` fires as soon as
   *    the child ends, while the IPC channel may still hold the unread result
   *    message - so a fast child would race its own result and the listener
   *    would invent a "No message received" failure. `close` only fires once
   *    the channel is drained, so at that point the message is genuinely lost.
   *  - `error` covers fork() itself failing (missing entry file, a bad
   *    `execArgv`); it emits `error` and never `close`, so without this the
   *    test hangs until the vitest timeout instead of failing with a reason.
   *  - the settle guard keeps those races from resolving the promise twice.
   */
  function runSandbox(
    args: string[],
    options: { env?: NodeJS.ProcessEnv; killAfterMs?: number } = {},
  ): Promise<SandboxResult> {
    return new Promise<SandboxResult>((resolve) => {
      const child = fork(runnerPath, args, {
        silent: true,
        execArgv: ['-r', 'tsx/cjs'],
        ...(options.env ? { env: options.env } : {}),
      });

      let settled = false;
      let killTimer: NodeJS.Timeout | undefined;
      let killedByTest = false;

      const finish = (result: SandboxResult): void => {
        if (settled) return;
        settled = true;
        if (killTimer) clearTimeout(killTimer);
        resolve(result);
      };

      const failure = (stderr: string, exitCode: number, timedOut: boolean): SandboxResult => ({
        success: false,
        stdout: '',
        stderr,
        exitCode,
        durationMs: 0,
        timedOut,
      });

      child.on('message', (msg) => finish(msg as SandboxResult));

      child.on('close', (code) => {
        finish(
          killedByTest
            ? failure('Killed by test timeout', 1, true)
            : failure(`No result message received (child exited with code ${code ?? 'null'})`, code ?? 1, false),
        );
      });

      child.on('error', (err) => {
        finish(failure(`Failed to fork sandbox runner: ${String(err)}`, 1, false));
      });

      if (options.killAfterMs) {
        killTimer = setTimeout(() => {
          killedByTest = true;
          child.kill();
        }, options.killAfterMs);
      }
    });
  }

  it('executes simple command successfully', async () => {
    const result = await runSandbox(['node', '--version']);

    expect(result.success).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('v');
  });

  it('captures stderr output', async () => {
    const result = await runSandbox(['node', '-e', 'console.error("error message")']);

    expect(result.success).toBe(true);
    expect(result.stderr).toContain('error message');
  });

  it('handles command failure with exit code', async () => {
    const result = await runSandbox(['node', '-e', 'process.exit(42)']);

    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(42);
  });

  it('respects timeout from environment', async () => {
    const result = await runSandbox(['node', '-e', 'setTimeout(() => {}, 10000)'], {
      env: {
        ...process.env,
        CODEYANG_SANDBOX_TIMEOUT: '500',
      },
      // Safety net only: the runner's own execFile timeout (500ms) should fire
      // and report timedOut first.
      killAfterMs: 2000,
    });

    expect(result.timedOut).toBe(true);
    expect(result.success).toBe(false);
  });

  it('truncates large stdout', async () => {
    const result = await runSandbox(['node', '-e', 'console.log("x".repeat(2000000))'], {
      env: {
        ...process.env,
        CODEYANG_SANDBOX_MAX_STDOUT: '1000',
      },
    });

    expect(result.stdout.length).toBeLessThanOrEqual(1100); // Max + truncation message
    expect(result.stdout).toContain('truncated');
  });

  it('sets sandbox environment markers', async () => {
    const result = await runSandbox(['node', '-e', 'console.log(process.env.CODEYANG_SANDBOX)']);

    expect(result.stdout.trim()).toBe('1');
  });

  it('handles non-existent command', async () => {
    const result = await runSandbox(['nonexistent_command_xyz_12345']);

    expect(result.success).toBe(false);
    expect(result.exitCode).not.toBe(0);
  });

  it('reports execution duration', async () => {
    const result = await runSandbox(['node', '-e', 'setTimeout(() => {}, 100)']);

    expect(result.durationMs).toBeGreaterThan(90);
    // Upper bound is intentionally loose: `durationMs` covers forking a child
    // with tsx/cjs registration, which spikes past a tight bound when the suite
    // runs the whole project in parallel. This asserts the timer is reported and
    // plausible, not that the host is fast.
    expect(result.durationMs).toBeLessThan(10_000);
  });

  it('handles stderr truncation', async () => {
    const result = await runSandbox(['node', '-e', 'console.error("e".repeat(2000000))'], {
      env: {
        ...process.env,
        CODEYANG_SANDBOX_MAX_STDERR: '1000',
      },
    });

    expect(result.stderr.length).toBeLessThanOrEqual(1100);
    expect(result.stderr).toContain('truncated');
  });
});
