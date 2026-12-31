/**
 * Legacy environment variable compatibility.
 *
 * The project was renamed from `codeyang` to `CY`, so every variable moved
 * from `CODEYANG_*` to `CY_*`. Users with existing shell profiles, CI secrets
 * or docker-compose files still export the old names, so entry points call
 * {@link aliasLegacyEnv} before anything reads configuration: a legacy
 * `CODEYANG_FOO` is copied to `CY_FOO` when `CY_FOO` is unset. An explicit
 * `CY_FOO` always wins, so the alias never overrides new configuration.
 *
 * Dynamic access (`process.env[key]`) is deliberate: the variable names are
 * only known at runtime, and the static drift guard in
 * `src/config/env-drift.test.ts` only tracks literal reads.
 */

const LEGACY_PREFIX = 'CODEYANG_';
const PREFIX = 'CY_';

let applied = false;

/** Copy any unset `CY_*` variable from its legacy `CODEYANG_*` counterpart. */
export function aliasLegacyEnv(): void {
  if (applied) return;
  applied = true;

  for (const key of Object.keys(process.env)) {
    if (!key.startsWith(LEGACY_PREFIX)) continue;
    const modern = PREFIX + key.slice(LEGACY_PREFIX.length);
    if (process.env[modern] === undefined) {
      process.env[modern] = process.env[key];
    }
  }
}

/** Test-only: allow `aliasLegacyEnv` to run again in a fresh process scope. */
export function resetLegacyEnvAlias(): void {
  applied = false;
}
