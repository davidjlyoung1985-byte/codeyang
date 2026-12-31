/**
 * Unified CY data directory resolution.
 *
 * All modules that persist data under `~/.cy/` should use these helpers
 * instead of calling `homedir()` directly. This enables:
 *   - `CY_HOME` override (users can relocate their data directory)
 *   - Test isolation (tests point CY_HOME at a temp dir, never touching
 *     the real `~/.cy/`)
 *
 * NOTE: unlike `os.homedir()`, these helpers re-read the environment on every
 * call, so setting `CY_HOME` at any time (e.g. in vitest setupFiles)
 * takes effect immediately.
 */

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Legacy data directory from before the rename (when the project was called
 * `codeyang`). Read-only fallback: existing users keep their sessions,
 * permissions and config without having to move anything.
 */
export const LEGACY_HOME_DIR = '.codeyang';

/**
 * The modern CY data directory (`CY_HOME` → `~/.cy`). Writers use this so new
 * data never lands in the legacy directory.
 */
export function getCYHomeDir(): string {
  return process.env.CY_HOME || join(homedir(), '.cy');
}

/**
 * Resolve the CY data directory for reading/writing existing data.
 *
 * Order: `CY_HOME` → `~/.cy` (already exists) → `~/.codeyang` (legacy install)
 * → `~/.cy` (fresh install).
 */
export function getCYHome(): string {
  if (process.env.CY_HOME) return process.env.CY_HOME;
  const modern = join(homedir(), '.cy');
  if (existsSync(modern)) return modern;
  const legacy = join(homedir(), LEGACY_HOME_DIR);
  if (existsSync(legacy)) return legacy;
  return modern;
}

/** Resolve a path inside the CY data directory. */
export function cyPath(...segments: string[]): string {
  return join(getCYHome(), ...segments);
}
