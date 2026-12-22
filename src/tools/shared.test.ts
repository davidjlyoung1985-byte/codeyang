import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resolveSafePath, resolveSafePathAsync } from './shared.js';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

describe('shared - resolveSafePath', () => {
  let testDir: string;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    // Save original environment
    originalEnv = { ...process.env };

    // Create test directory
    testDir = path.join(tmpdir(), `codeyang-shared-test-${randomUUID()}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    // Restore original environment
    process.env = originalEnv;

    // Clean up test directory
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  describe('without sandbox', () => {
    it('should resolve absolute path', () => {
      delete process.env['CODEX_SANDBOX'];

      const result = resolveSafePath('/test/path');

      expect(result).toBe(path.resolve('/test/path'));
    });

    it('should resolve relative path', () => {
      delete process.env['CODEX_SANDBOX'];

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should use process.cwd() when no cwd provided', () => {
      delete process.env['CODEX_SANDBOX'];

      const result = resolveSafePath('test.txt');

      expect(result).toBe(path.resolve(process.cwd(), 'test.txt'));
    });
  });

  describe('with sandbox', () => {
    beforeEach(() => {
      process.env['CODEX_SANDBOX'] = testDir;
    });

    it('should allow path inside sandbox', () => {
      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should allow path equal to sandbox', () => {
      const result = resolveSafePath('.', testDir);

      expect(result).toBe(testDir);
    });

    it('should block path outside sandbox', () => {
      expect(() => {
        resolveSafePath('../outside.txt', testDir);
      }).toThrow(/Path traversal blocked/);
    });

    it('should block absolute path outside sandbox', () => {
      const outsidePath = path.join(tmpdir(), 'outside.txt');

      expect(() => {
        resolveSafePath(outsidePath, testDir);
      }).toThrow(/Path traversal blocked/);
    });

    it('should handle non-existent sandbox directory', () => {
      const nonExistentSandbox = path.join(testDir, 'does-not-exist');
      process.env['CODEX_SANDBOX'] = nonExistentSandbox;

      // Should not throw for paths inside non-existent sandbox
      const result = resolveSafePath('test.txt', nonExistentSandbox);

      expect(result).toBe(path.join(nonExistentSandbox, 'test.txt'));
    });

    it('should handle non-existent target path', () => {
      const result = resolveSafePath('non-existent.txt', testDir);

      expect(result).toBe(path.join(testDir, 'non-existent.txt'));
    });

    // Regression: the sandbox base was canonicalised with a bare realpath(),
    // which throws when the sandbox does not exist yet, leaving absSandbox in
    // its logical form while the target was normalised through its deepest
    // existing ancestor. The two forms then never shared a prefix and every
    // path inside the sandbox was rejected. On Windows this surfaced as an 8.3
    // short name (RUNNER~1) versus its long name (runneradmin); a symlinked
    // parent reproduces the same divergence on any platform.
    it('should accept a path inside a non-existent sandbox reached through a symlinked parent', async () => {
      const outsideDir = path.join(tmpdir(), `codeyang-shared-outside-${randomUUID()}`);
      const linkDir = path.join(testDir, 'link-to-outside');
      await fs.mkdir(outsideDir, { recursive: true });

      try {
        try {
          await fs.symlink(outsideDir, linkDir, 'junction');
        } catch {
          return; // symlinks unavailable (e.g. unprivileged Windows) - skip
        }

        const sandboxViaLink = path.join(linkDir, 'not-created-yet');
        process.env['CODEX_SANDBOX'] = sandboxViaLink;

        const result = resolveSafePath('test.txt', sandboxViaLink);

        expect(result).toBe(path.join(sandboxViaLink, 'test.txt'));
      } finally {
        await fs.rm(outsideDir, { recursive: true, force: true });
      }
    });
  });

  describe('with drive whitelist (Windows)', () => {
    beforeEach(() => {
      process.env['CODEX_SANDBOX'] = testDir;
    });

    it('should allow whitelisted drive inside sandbox', () => {
      const driveLetter = testDir.charAt(0).toUpperCase();
      process.env['CODEYANG_ALLOW_DRIVES'] = driveLetter;

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should block whitelisted drive outside sandbox', () => {
      const driveLetter = testDir.charAt(0).toUpperCase();
      process.env['CODEYANG_ALLOW_DRIVES'] = driveLetter;

      expect(() => {
        resolveSafePath('../outside.txt', testDir);
      }).toThrow(/Path traversal blocked.*outside sandbox/);
    });

    it('should handle multiple whitelisted drives', () => {
      process.env['CODEYANG_ALLOW_DRIVES'] = 'C,D,E';

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should handle drives with colons', () => {
      process.env['CODEYANG_ALLOW_DRIVES'] = 'C:,D:,E:';

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should handle empty drive whitelist', () => {
      process.env['CODEYANG_ALLOW_DRIVES'] = ',,';

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should trim whitespace in drive list', () => {
      process.env['CODEYANG_ALLOW_DRIVES'] = ' C , D , E ';

      const result = resolveSafePath('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });
  });

  describe('symlink handling', () => {
    it('should resolve symlinks in existing paths', async () => {
      process.env['CODEX_SANDBOX'] = testDir;

      const targetFile = path.join(testDir, 'target.txt');
      const linkFile = path.join(testDir, 'link.txt');

      await fs.writeFile(targetFile, 'content');

      try {
        await fs.symlink(targetFile, linkFile);

        const result = resolveSafePath(linkFile, testDir);

        expect(result).toBeDefined();
      } catch (err) {
        // Skip test if symlinks not supported
        if ((err as NodeJS.ErrnoException).code === 'EPERM') {
          return;
        }
        throw err;
      }
    });
  });
});

describe('shared - resolveSafePathAsync', () => {
  let testDir: string;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(async () => {
    originalEnv = { ...process.env };
    testDir = path.join(tmpdir(), `codeyang-shared-async-test-${randomUUID()}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    process.env = originalEnv;
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  describe('without sandbox', () => {
    it('should resolve absolute path', async () => {
      delete process.env['CODEX_SANDBOX'];

      const result = await resolveSafePathAsync('/test/path');

      expect(result).toBe(path.resolve('/test/path'));
    });

    it('should resolve relative path', async () => {
      delete process.env['CODEX_SANDBOX'];

      const result = await resolveSafePathAsync('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });
  });

  describe('with sandbox', () => {
    beforeEach(() => {
      process.env['CODEX_SANDBOX'] = testDir;
    });

    it('should allow path inside sandbox', async () => {
      const result = await resolveSafePathAsync('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should block path outside sandbox', async () => {
      await expect(async () => {
        await resolveSafePathAsync('../outside.txt', testDir);
      }).rejects.toThrow(/Path traversal blocked/);
    });

    it('should handle non-existent sandbox directory', async () => {
      const nonExistentSandbox = path.join(testDir, 'does-not-exist');
      process.env['CODEX_SANDBOX'] = nonExistentSandbox;

      const result = await resolveSafePathAsync('test.txt', nonExistentSandbox);

      expect(result).toBe(path.join(nonExistentSandbox, 'test.txt'));
    });

    // Regression: same divergence as the synchronous variant above - see the
    // comment there. This is the one that actually failed on Windows CI.
    it('should accept a path inside a non-existent sandbox reached through a symlinked parent', async () => {
      const outsideDir = path.join(tmpdir(), `codeyang-shared-async-outside-${randomUUID()}`);
      const linkDir = path.join(testDir, 'link-to-outside');
      await fs.mkdir(outsideDir, { recursive: true });

      try {
        try {
          await fs.symlink(outsideDir, linkDir, 'junction');
        } catch {
          return; // symlinks unavailable (e.g. unprivileged Windows) - skip
        }

        const sandboxViaLink = path.join(linkDir, 'not-created-yet');
        process.env['CODEX_SANDBOX'] = sandboxViaLink;

        const result = await resolveSafePathAsync('test.txt', sandboxViaLink);

        expect(result).toBe(path.join(sandboxViaLink, 'test.txt'));
      } finally {
        await fs.rm(outsideDir, { recursive: true, force: true });
      }
    });

    // Regression: the async variant did `try { realpath } catch { use resolved }`
    // while the sync one used realpathAllowingMissing(). For a path that does not
    // exist yet behind a symlink, only the sync form could see where it really
    // pointed; the async form fell back to the logical path and let it through.
    it('should agree with the synchronous variant for a not-yet-created nested path', async () => {
      const nested = path.join('a', 'b', 'c', 'new-file.txt');

      const syncResult = resolveSafePath(nested, testDir);
      const asyncResult = await resolveSafePathAsync(nested, testDir);

      expect(asyncResult).toBe(syncResult);
    });

    it('should block a not-yet-created path that escapes through a symlink', async () => {
      const outsideDir = path.join(tmpdir(), `codeyang-outside-${randomUUID()}`);
      const escapeLink = path.join(testDir, 'escape');
      await fs.mkdir(outsideDir, { recursive: true });

      try {
        await fs.symlink(outsideDir, escapeLink, 'junction');
      } catch {
        await fs.rm(outsideDir, { recursive: true, force: true });
        return; // symlink creation needs privileges on Windows — not our concern
      }

      try {
        // `secret.txt` exists nowhere: the check has to resolve the symlinked
        // ancestor to notice the target lives outside the sandbox.
        const target = path.join('escape', 'secret.txt');

        expect(() => resolveSafePath(target, testDir)).toThrow(/Path traversal blocked/);
        await expect(resolveSafePathAsync(target, testDir)).rejects.toThrow(/Path traversal blocked/);
      } finally {
        await fs.rm(outsideDir, { recursive: true, force: true });
      }
    });

    it('should block traversal out of a symlinked sandbox root', async () => {
      const realDir = path.join(testDir, 'real');
      const linkDir = path.join(testDir, 'link');
      await fs.mkdir(realDir, { recursive: true });

      try {
        await fs.symlink(realDir, linkDir, 'junction');
      } catch {
        return;
      }

      process.env['CODEX_SANDBOX'] = linkDir;

      // Both forms resolve the symlinked sandbox root before comparing prefixes,
      // so the not-yet-created file is accepted rather than rejected.
      const syncResult = resolveSafePath('new-file.txt', linkDir);
      const asyncResult = await resolveSafePathAsync('new-file.txt', linkDir);

      expect(asyncResult).toBe(syncResult);
      await expect(resolveSafePathAsync('../escape.txt', linkDir)).rejects.toThrow(/Path traversal blocked/);
    });
  });

  describe('with drive whitelist', () => {
    beforeEach(() => {
      process.env['CODEX_SANDBOX'] = testDir;
    });

    it('should allow whitelisted drive inside sandbox', async () => {
      const driveLetter = testDir.charAt(0).toUpperCase();
      process.env['CODEYANG_ALLOW_DRIVES'] = driveLetter;

      const result = await resolveSafePathAsync('test.txt', testDir);

      expect(result).toBe(path.join(testDir, 'test.txt'));
    });

    it('should block whitelisted drive outside sandbox', async () => {
      const driveLetter = testDir.charAt(0).toUpperCase();
      process.env['CODEYANG_ALLOW_DRIVES'] = driveLetter;

      await expect(async () => {
        await resolveSafePathAsync('../outside.txt', testDir);
      }).rejects.toThrow(/Path traversal blocked.*outside sandbox/);
    });
  });
});
