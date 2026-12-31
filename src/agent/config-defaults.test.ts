import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { config, resetConfigState } from './config.js';
import { getEnvSpec, envNames } from '../config/env.js';

/**
 * Baseline test: the runtime defaults must equal the declared defaults.
 *
 * `src/config/env.ts` is the single source of truth, and `--help` renders
 * whatever it says. Before this test existed the two drifted silently and
 * nothing caught it:
 *
 *   CY_MAX_TOKENS    spec 32000   code 8192
 *   CY_MAX_TURNS     spec 50      code 40
 *   CY_SEARCH_API    spec google  code duckduckgo
 *   CY_PLANNER       spec false   code true
 *
 * Every row below is a value a user can read from `--help` and rely on. If the
 * spec changes, this test fails until the runtime getter follows — which is
 * the point.
 */

/** Clear every declared variable so each assertion sees the pure default. */
function clearAllEnv(): void {
  for (const name of envNames()) delete process.env[name];
}

describe('config defaults match the env spec', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    clearAllEnv();
    resetConfigState();
  });

  afterEach(() => {
    process.env = originalEnv;
    resetConfigState();
  });

  const cases: Array<{ env: string; read: () => unknown }> = [
    { env: 'CY_MAX_TOKENS', read: () => config.maxTokens },
    { env: 'CY_MAX_TURNS', read: () => config.maxTurns },
    { env: 'CY_MAX_RETRIES', read: () => config.maxRetries },
    { env: 'CY_TEMPERATURE', read: () => config.temperature },
    { env: 'CY_AUTO_VERIFY', read: () => config.autoVerify },
    { env: 'CY_AUTO_FIX', read: () => config.autoFixOnError },
    { env: 'CY_WATCH', read: () => config.watchMode },
    { env: 'CY_PLANNER', read: () => config.planner.enabled },
    { env: 'CY_PLANNER_AUTO', read: () => config.planner.autoDetect },
    { env: 'CY_PLANNER_APPROVAL', read: () => config.planner.requireApproval },
    { env: 'CY_PLANNER_THRESHOLD', read: () => config.planner.complexityThreshold },
    { env: 'CY_PLANNER_RETRIES', read: () => config.planner.maxRetries },
    { env: 'CY_REFLEXION', read: () => config.reflexion.enabled },
    { env: 'CY_REFLEXION_AUTO_INJECT', read: () => config.reflexion.autoInject },
    { env: 'CY_REFLEXION_THRESHOLD', read: () => config.reflexion.failureThreshold },
    { env: 'CY_REFLEXION_MAX', read: () => config.reflexion.maxReflections },
  ];

  it.each(cases)('$env: runtime default equals the declared default', ({ env, read }) => {
    const spec = getEnvSpec(env);
    expect(spec, `${env} must be declared in src/config/env.ts`).toBeDefined();
    expect(spec!.default, `${env} must declare a default`).toBeDefined();
    expect(read(), `${env}: agent/config.ts default drifted from the spec`).toEqual(spec!.default);
  });

  it('keeps the search defaults consistent between spec and WebSearchTool', () => {
    // DuckDuckGo is the only backend that works without an API key; a default
    // of 'google' makes a fresh install fail with "requires CY_SEARCH_KEY".
    expect(getEnvSpec('CY_SEARCH_API')!.default).toBe('duckduckgo');
    // Fallback off, so a failure still reports its cause.
    expect(getEnvSpec('CY_SEARCH_FALLBACK')!.default).toBe(false);
  });

  it('keeps the prompt-cache defaults consistent with the worker default', () => {
    // Caching is opt-out (see prompt-cache.ts); the declared defaults must say so.
    expect(getEnvSpec('CY_PROMPT_CACHE')!.default).toBe(true);
    expect(getEnvSpec('CY_PROMPT_CACHE_MESSAGES')!.default).toBe(true);
  });

  it('exposes a TTL variable that accepts the values the code compares against', () => {
    const ttl = getEnvSpec('CY_PROMPT_CACHE_TTL')!;
    expect(ttl.kind).toBe('string');
    expect(ttl.choices).toContain('1h');
  });
});
