import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  envString,
  envInt,
  envFloat,
  envBool,
  envList,
  envSecret,
  envBoolOr,
  envIntOr,
  envFloatOr,
  envStringOr,
  getEnvWarnings,
  clearEnvWarnings,
} from './envReader.js';
import { renderEnvHelp } from './envHelp.js';
import { ENV_SPECS } from './env.js';

const KEYS = ENV_SPECS.map((s) => s.name);

describe('envReader', () => {
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  describe('envString', () => {
    it('reads a value', () => {
      process.env['CODEYANG_BASE_URL'] = 'https://x';
      expect(envString('CODEYANG_BASE_URL')).toBe('https://x');
    });

    it('falls back to the declared default', () => {
      expect(envString('CODEYANG_MODEL')).toBe('deepseek-chat');
    });

    it('treats an empty string as unset', () => {
      process.env['CODEYANG_BASE_URL'] = '';
      expect(envString('CODEYANG_BASE_URL', 'fallback')).toBe('fallback');
    });

    it('throws for an unknown variable', () => {
      expect(() => envString('NOT_DECLARED')).toThrow(/Unknown environment variable/);
    });

    it('enforces declared choices', () => {
      process.env['CODEYANG_PERMIT_RM'] = 'maybe';
      expect(() => envString('CODEYANG_PERMIT_RM')).toThrow(/must be one of allow \| ask \| deny/);
    });

    it('accepts a declared choice', () => {
      process.env['CODEYANG_PERMIT_RM'] = 'deny';
      expect(envString('CODEYANG_PERMIT_RM')).toBe('deny');
    });

    it('throws when required and absent with no default', () => {
      expect(() => envString('CODEYANG_TLS_CERT')).toThrow(/required/);
    });
  });

  describe('envInt', () => {
    it('parses an integer', () => {
      process.env['CODEYANG_MAX_TOKENS'] = '1234';
      expect(envInt('CODEYANG_MAX_TOKENS')).toBe(1234);
    });

    it('uses the declared default', () => {
      expect(envInt('CODEYANG_MAX_TOKENS')).toBe(32000);
    });

    it('throws on a non-numeric value instead of silently defaulting', () => {
      process.env['CODEYANG_MAX_TOKENS'] = 'lots';
      expect(() => envInt('CODEYANG_MAX_TOKENS')).toThrow(/must be an integer/);
    });

    it('throws when required and absent with no default', () => {
      // BRIDGE_PORT is declared as an int without a default: the bridge server
      // falls back to its own DEFAULT_PORT, so the spec must not invent one.
      expect(() => envInt('BRIDGE_PORT')).toThrow(/required/);
    });

    it('uses the declared default for the Qt timeouts instead of the code literal', () => {
      expect(envInt('QT_BUILD_COMPILE_TIMEOUT')).toBe(300000);
      expect(envInt('QT_BUILD_CONFIG_TIMEOUT')).toBe(120000);
    });
  });

  describe('envFloat', () => {
    it('parses a float', () => {
      process.env['CODEYANG_CB_RATE'] = '0.25';
      expect(envFloat('CODEYANG_CB_RATE')).toBe(0.25);
    });

    it('uses the declared default', () => {
      expect(envFloat('CODEYANG_CB_RATE')).toBe(0.5);
    });

    it('throws on garbage', () => {
      process.env['CODEYANG_CB_RATE'] = 'half';
      expect(() => envFloat('CODEYANG_CB_RATE')).toThrow(/must be a number/);
    });
  });

  describe('envBool', () => {
    it.each(['true', 'TRUE', '1', 'yes', 'on'])('treats %s as true', (v) => {
      process.env['CODEYANG_AUTO_VERIFY'] = v;
      expect(envBool('CODEYANG_AUTO_VERIFY')).toBe(true);
    });

    it.each(['false', 'FALSE', '0', 'no', 'off'])('treats %s as false', (v) => {
      // This is the regression that `Boolean(process.env.X)` got wrong:
      // the string "false" is truthy in JS.
      process.env['CODEYANG_AUTO_VERIFY'] = v;
      expect(envBool('CODEYANG_AUTO_VERIFY')).toBe(false);
    });

    it('uses the declared default when unset', () => {
      expect(envBool('CODEYANG_SANDBOX_BLOCK_NETWORK')).toBe(false);
      expect(envBool('CODEYANG_AUTO_VERIFY')).toBe(true);
    });

    it('throws on an unrecognised value', () => {
      process.env['CODEYANG_AUTO_VERIFY'] = 'perhaps';
      expect(() => envBool('CODEYANG_AUTO_VERIFY')).toThrow(/must be a boolean/);
    });
  });

  describe('envList', () => {
    it('splits, trims and drops empties', () => {
      process.env['CODEYANG_DENY_COMMANDS'] = ' rm , ,shutdown, reboot ';
      expect(envList('CODEYANG_DENY_COMMANDS')).toEqual(['rm', 'shutdown', 'reboot']);
    });

    it('returns an empty array when unset', () => {
      expect(envList('CODEYANG_DENY_COMMANDS')).toEqual([]);
    });

    it('throws for an unknown variable', () => {
      expect(() => envList('NOPE')).toThrow(/Unknown environment variable/);
    });
  });

  describe('envSecret', () => {
    it('reads the value', () => {
      process.env['CODEYANG_API_KEY'] = 'sk-abc';
      expect(envSecret('CODEYANG_API_KEY')).toBe('sk-abc');
    });

    it('returns the fallback when unset', () => {
      expect(envSecret('CODEYANG_API_KEY')).toBe('');
      expect(envSecret('CODEYANG_API_KEY', 'dflt')).toBe('dflt');
    });
  });

  /**
   * The tolerant readers exist because the strict ones take the process down.
   * `logger.ts` reads CODEYANG_DEBUG at module scope and is imported by 28
   * files, so `CODEYANG_DEBUG=verbose` used to make every command fail with an
   * uncaught throw before main() ran. These tests pin the no-throw contract
   * and the fallback precedence the config-file layer relies on.
   */
  describe('tolerant readers', () => {
    it('returns the fallback (not the spec default) when unset', () => {
      // This is the precedence that makes `env > config file > default` work:
      // envInt would have returned spec.default (3) and ignored the config file.
      expect(envIntOr('CODEYANG_MAX_RETRIES', 7)).toBe(7);
      expect(envBoolOr('CODEYANG_AUTO_VERIFY', false)).toBe(false);
      expect(envFloatOr('CODEYANG_CB_RATE', 0.9)).toBe(0.9);
      expect(envStringOr('CODEYANG_MODEL', 'custom-model')).toBe('custom-model');
    });

    it('prefers a valid environment value over the fallback', () => {
      process.env['CODEYANG_MAX_RETRIES'] = '5';
      process.env['CODEYANG_AUTO_VERIFY'] = 'no';
      expect(envIntOr('CODEYANG_MAX_RETRIES', 7)).toBe(5);
      expect(envBoolOr('CODEYANG_AUTO_VERIFY', true)).toBe(false);
    });

    it('never throws on garbage — it warns and falls back', () => {
      process.env['CODEYANG_DEBUG'] = 'verbose';
      process.env['CODEYANG_MAX_TOKENS'] = 'lots';
      process.env['CODEYANG_CB_RATE'] = 'half';
      process.env['CODEYANG_PROVIDER'] = 'not-a-provider';

      expect(() => envBoolOr('CODEYANG_DEBUG', false)).not.toThrow();
      expect(envBoolOr('CODEYANG_DEBUG', false)).toBe(false);
      expect(envIntOr('CODEYANG_MAX_TOKENS', 1234)).toBe(1234);
      expect(envFloatOr('CODEYANG_CB_RATE', 0.5)).toBe(0.5);
      expect(envStringOr('CODEYANG_PROVIDER', 'deepseek')).toBe('deepseek');
    });

    it('records a warning for each malformed value', () => {
      clearEnvWarnings();
      process.env['CODEYANG_MAX_TOKENS'] = 'lots';
      envIntOr('CODEYANG_MAX_TOKENS', 1234);

      const warnings = getEnvWarnings();
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain('CODEYANG_MAX_TOKENS');
      expect(warnings[0]).toContain('lots');
    });

    it('warns once per message even when the getter is called repeatedly', () => {
      clearEnvWarnings();
      process.env['CODEYANG_MAX_TOKENS'] = 'lots';
      envIntOr('CODEYANG_MAX_TOKENS', 1);
      envIntOr('CODEYANG_MAX_TOKENS', 1);
      envIntOr('CODEYANG_MAX_TOKENS', 1);
      expect(getEnvWarnings()).toHaveLength(1);
    });

    it('still rejects an undeclared variable name', () => {
      // Unknown names stay a programming error: they mean the spec is missing.
      expect(() => envBoolOr('NOT_DECLARED', false)).toThrow(/Unknown environment variable/);
    });
  });
});

describe('envHelp', () => {
  it('lists every declared variable', () => {
    const help = renderEnvHelp();
    for (const spec of ENV_SPECS) {
      expect(help, `help is missing ${spec.name}`).toContain(spec.name);
    }
  });

  it('groups output by category heading', () => {
    const help = renderEnvHelp();
    expect(help).toMatch(/# API credentials/);
    expect(help).toMatch(/# Permissions/);
    expect(help).toMatch(/# Sandbox/);
  });

  it('shows choices and defaults', () => {
    const help = renderEnvHelp();
    expect(help).toContain('allow|ask|deny');
    expect(help).toContain('default: deepseek-chat');
  });

  it('honours the indent argument', () => {
    const help = renderEnvHelp('>>');
    for (const line of help.split('\n').filter(Boolean)) {
      expect(line.startsWith('>>')).toBe(true);
    }
  });
});
