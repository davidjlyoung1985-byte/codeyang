import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ENV_SPECS, envNames, getEnvSpec, envByCategory } from './env.js';

/**
 * Drift guard.
 *
 * `src/config/index.ts` used to claim it was "unified configuration replacing
 * scattered process.env access". In reality it declared 25 names, 5 of which
 * were wrong (CY_WATCH_MODE vs the CY_WATCH the agent actually
 * reads), and it covered 15 of the 61 variables read across 27 files. The
 * `--help` output listed 8. Nothing could enumerate the real surface, so no
 * one noticed.
 *
 * These tests fail the build if that happens again.
 */

const SRC = join(__dirname, '..');

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      collectSourceFiles(full, out);
    } else if (entry.name.endsWith('.ts') && !/\.(test|bench)\.ts$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** name -> files that read it */
function scanEnvUsage(): Map<string, string[]> {
  const usage = new Map<string, string[]>();

  /**
   * The two supported read styles:
   *   1. process.env['NAME'] / process.env.NAME — direct access
   *   2. envInt('NAME') / envBoolOr('NAME', …) / … — the typed accessors in
   *      envReader.ts, strict or tolerant.
   *
   * Dynamic lookups (`process.env[someKey]`) are deliberately NOT supported
   * here: they cannot be checked by a static guard, and papering over one with
   * a hardcoded list of names would make the guard lie. The fix belongs at the
   * read site — name the variable literally.
   */
  const PATTERNS = [
    /process\.env(?:\[['"]|\.)([A-Z0-9_]+)/g,
    /\benv(?:Int|String|Bool|Float|List|Secret)(?:Or)?\(\s*['"]([A-Z0-9_]+)['"]/g,
  ];

  for (const file of collectSourceFiles(SRC)) {
    const rel = relative(SRC, file).replace(/\\/g, '/');
    // env.ts is the registry itself; envReader.ts is the typed accessor layer.
    if (rel === 'config/env.ts' || rel === 'config/envReader.ts') continue;
    const src = readFileSync(file, 'utf8');

    for (const pattern of PATTERNS) {
      for (const m of src.matchAll(pattern)) {
        const list = usage.get(m[1]) ?? [];
        if (!list.includes(rel)) list.push(rel);
        usage.set(m[1], list);
      }
    }
  }
  return usage;
}

/** Strip // and /* *\/ comments so prose about `process.env[key]` is not reported. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * Files that touch the environment through a computed key
 * (`process.env[someVariable]`). The drift guard above cannot see those reads,
 * so they are enumerated here instead — with the reason each one is allowed.
 * Adding a dynamic read anywhere else fails this test and forces a decision.
 */
const DYNAMIC_ENV_ACCESS_ALLOWED: Record<string, string> = {
  'config/envReader.ts': 'the typed accessor layer itself — resolves names against the spec',
  'utils/dotenv.ts': 'generic .env loader — must be able to write/read any key',
  'utils/testHelpers.ts': 'test fixture helper — sets and restores arbitrary keys',
  'utils/env-compat.ts': 'aliases legacy CODEYANG_* names to CY_* — the legacy suffix is only known at runtime',
};

function findDynamicEnvAccess(): string[] {
  const offenders: string[] = [];
  for (const file of collectSourceFiles(SRC)) {
    const rel = relative(SRC, file).replace(/\\/g, '/');
    if (rel in DYNAMIC_ENV_ACCESS_ALLOWED) continue;
    const src = stripComments(readFileSync(file, 'utf8'));
    if (/process\.env\[\s*(?!['"])/.test(src)) offenders.push(rel);
  }
  return offenders.sort();
}

/**
 * Call sites that deliberately fall back to a value *other* than the declared
 * default, because one consumer wants different tuning than the documented
 * default. Keyed by `<file>:<NAME>=<fallback>` and pinned to the exact value,
 * so any *new* divergence — or a change to a pinned one — still fails.
 *
 * Never add an entry to paper over a typo: if the fallback should match the
 * default, fix the call site instead.
 */
const FALLBACK_OVERRIDES_ALLOWED: Record<string, string> = {
  'agent/Agent.ts:CY_CB_THRESHOLD=10': 'tool-execute breaker is deliberately stricter than the llm-api default (5)',
  'agent/Agent.ts:CY_CB_RESET_MS=15000': 'tool-execute breaker retries faster than the llm-api default (30s)',
  'agent/Agent.ts:CY_CB_SLOW_MS=60000': 'tool-execute breaker tolerates slower calls than the llm-api default (30s)',
};

/**
 * Every `envXxxOr('NAME', <literal>)` call site, paired with its literal
 * fallback. The tolerant readers use that fallback when the variable is unset,
 * so it *is* the runtime default — it must equal the declared default or
 * `--help` lies.
 *
 * This is the guard that would have caught `STREAM_TIMEOUT_MS = 180_000` while
 * the spec said 300000 (a silent 40% timeout cut).
 */
function findTolerantFallbacks(): Array<{ rel: string; name: string; fallback: string }> {
  const out: Array<{ rel: string; name: string; fallback: string }> = [];
  const CALL = /\benv(?:Int|Bool|Float|String)Or\(\s*['"]([A-Z0-9_]+)['"]\s*,\s*([^)]+?)\s*\)/g;

  for (const file of collectSourceFiles(SRC)) {
    const rel = relative(SRC, file).replace(/\\/g, '/');
    const src = stripComments(readFileSync(file, 'utf8'));
    for (const m of src.matchAll(CALL)) {
      const fallback = m[2]!.trim();
      // Only plain literals can be compared statically; anything else
      // (`localConfig.maxRetries ?? 3`, `LIMIT_ENV['x'].fallback`) is a layered
      // value and is covered by its own unit test.
      const isPlain =
        /^-?\d+(?:_\d+)*(?:\.\d+)?$/.test(fallback) ||
        /^['"][^'"]*['"]$/.test(fallback) ||
        /^(true|false)$/.test(fallback);
      if (isPlain) out.push({ rel, name: m[1]!, fallback });
    }
  }
  return out;
}

/** Normalise a literal token to a JS value for comparison with spec.default. */
function literalToValue(token: string): string | number | boolean {
  if (token === 'true') return true;
  if (token === 'false') return false;
  if (/^['"]/.test(token)) return token.slice(1, -1);
  return Number(token.replace(/_/g, ''));
}

const USAGE = scanEnvUsage();
const DECLARED = new Set(envNames());

describe('env registry / drift guard', () => {
  it('declares every variable that is actually read', () => {
    const undeclared = [...USAGE.keys()].filter((n) => !DECLARED.has(n)).sort();
    expect(
      undeclared,
      `These variables are read in src/ but missing from src/config/env.ts:\n` +
        undeclared.map((n) => `  ${n}  <- ${USAGE.get(n)!.join(', ')}`).join('\n'),
    ).toEqual([]);
  });

  it('has no declared variable that nothing reads', () => {
    // PATH and HOME are read by tools via process.env, so they appear in USAGE.
    const unread = [...DECLARED].filter((n) => !USAGE.has(n)).sort();
    expect(
      unread,
      `These variables are declared in src/config/env.ts but never read:\n  ` + unread.join('\n  '),
    ).toEqual([]);
  });

  it('has no duplicate declarations', () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const s of ENV_SPECS) {
      if (seen.has(s.name)) dupes.push(s.name);
      seen.add(s.name);
    }
    expect(dupes).toEqual([]);
  });

  it('gives every variable a non-empty description', () => {
    const missing = ENV_SPECS.filter((s) => !s.description || s.description.trim().length < 5).map((s) => s.name);
    expect(missing).toEqual([]);
  });

  it('marks credentials as secret', () => {
    const shouldBeSecret = [
      'CY_API_KEY',
      'DEEPSEEK_API_KEY',
      'GITHUB_TOKEN',
      'BRIDGE_TOKEN',
      'CY_WEB_API_KEY',
      'CY_SEARCH_KEY',
    ];
    for (const name of shouldBeSecret) {
      const spec = getEnvSpec(name);
      expect(spec, `${name} should be declared`).toBeDefined();
      expect(spec!.secret, `${name} should be flagged secret`).toBe(true);
    }
  });

  it('declares choices for enum-like variables', () => {
    for (const name of ['CY_PERMIT_RM', 'CY_PERMIT_SUDO', 'CY_PERMIT_FORCE']) {
      const spec = getEnvSpec(name)!;
      expect(spec.choices, `${name} should constrain its values`).toEqual(['allow', 'ask', 'deny']);
    }
    expect(getEnvSpec('CY_PROMPT_CACHE_TTL')!.choices).toEqual(['5m', '1h']);
    expect(getEnvSpec('CY_PROVIDER')!.choices).toEqual(['anthropic', 'deepseek', 'openai']);
  });
});

describe('env registry / lookups', () => {
  it('resolves a known variable', () => {
    expect(getEnvSpec('CY_MODEL')?.kind).toBe('string');
  });

  it('returns undefined for an unknown variable', () => {
    expect(getEnvSpec('NOT_A_REAL_VAR')).toBeUndefined();
  });

  it('groups every variable under exactly one category', () => {
    const grouped = envByCategory();
    const total = [...grouped.values()].reduce((a, list) => a + list.length, 0);
    expect(total).toBe(ENV_SPECS.length);
  });

  it('exposes at least the documented categories', () => {
    const groups = envByCategory();
    for (const cat of ['api', 'model', 'agent', 'permission', 'sandbox', 'tools', 'bridge', 'web']) {
      expect(groups.has(cat as never), `missing category ${cat}`).toBe(true);
    }
  });
});

describe('env registry / static readability', () => {
  it('has no env access through a computed key outside the allowlist', () => {
    // `process.env[someKey]` cannot be checked by the drift guard, so a typo or
    // an undeclared name can hide there. rateLimiter.ts used to do exactly
    // that (`CY_${category.toUpperCase()}_LIMIT`) and the guard reported
    // the variables as "declared but never read" instead of seeing the read.
    const offenders = findDynamicEnvAccess();
    expect(
      offenders,
      `These files read the environment through a computed key:\n  ` +
        offenders.join('\n  ') +
        `\nName the variable literally, or add the file to DYNAMIC_ENV_ACCESS_ALLOWED with a reason.`,
    ).toEqual([]);
  });

  it('every tolerant-reader fallback equals the declared default', () => {
    const mismatches: string[] = [];
    for (const { rel, name, fallback } of findTolerantFallbacks()) {
      const spec = getEnvSpec(name);
      if (!spec || spec.default === undefined) continue; // layered / undeclared default
      const actual = literalToValue(fallback);
      if (actual !== spec.default) {
        const key = `${rel}:${name}=${String(actual)}`;
        if (key in FALLBACK_OVERRIDES_ALLOWED) continue; // deliberate per-consumer tuning
        mismatches.push(`  ${name}: ${rel} passes ${fallback}, spec says ${String(spec.default)}`);
      }
    }
    expect(
      mismatches,
      `These call sites use a fallback that disagrees with src/config/env.ts:\n` +
        mismatches.join('\n') +
        `\nIf the divergence is deliberate, pin it in FALLBACK_OVERRIDES_ALLOWED with a reason.`,
    ).toEqual([]);
  });

  it('every pinned fallback override still describes a real divergence', () => {
    // A stale allowlist entry hides the next regression, so prune it.
    const seen = new Set<string>();
    for (const { rel, name, fallback } of findTolerantFallbacks()) {
      const spec = getEnvSpec(name);
      if (!spec || spec.default === undefined) continue;
      const actual = literalToValue(fallback);
      if (actual !== spec.default) seen.add(`${rel}:${name}=${String(actual)}`);
    }
    const stale = Object.keys(FALLBACK_OVERRIDES_ALLOWED).filter((k) => !seen.has(k));
    expect(stale, `These FALLBACK_OVERRIDES_ALLOWED entries no longer apply:\n  ${stale.join('\n  ')}`).toEqual([]);
  });

  it('gives every non-secret spec with choices a string kind', () => {
    // envBool/envInt reject a `choices` list they cannot compare against, and
    // CY_PROMPT_CACHE_TTL was declared `int` while the code compared it
    // to the string '1h' — envInt would have rejected the only legal value.
    const wrong = ENV_SPECS.filter(
      (s) => s.choices && !['string', 'secret'].includes(s.kind) && !['int', 'float'].includes(s.kind),
    ).map((s) => s.name);
    expect(wrong).toEqual([]);
    const ttl = getEnvSpec('CY_PROMPT_CACHE_TTL')!;
    expect(ttl.kind, 'TTL accepts 5m/1h, not a number').toBe('string');
    expect(ttl.choices).toEqual(['5m', '1h']);
  });
});
