/**
 * Typed readers for the variables declared in `env.ts`.
 *
 * Every getter validates against the spec: unknown names throw so typos surface
 * immediately, and enum-like variables are checked against their declared
 * `choices`.
 *
 * Two families of readers exist, and the difference matters:
 *
 *   envBool / envInt / ...       strict — a malformed value throws. Use these
 *                               inside validation paths, where the error is the
 *                               point, and where the caller catches it.
 *   envBoolOr / envIntOr / ...   tolerant — a malformed value records a warning
 *                               and returns the fallback. Use these at module
 *                               scope and in hot paths: a typo in `.env` must
 *                               never take the whole CLI down at import time.
 *                               (`logger.ts` is imported by 28 files, so a
 *                               throwing read there bricks every command.)
 *
 * Warnings collected by the tolerant readers are exposed via `getEnvWarnings()`
 * and printed once at startup, so the typo is reported without being fatal.
 */

import { getEnvSpec, type EnvSpec } from './env.js';

function specOrThrow(name: string): EnvSpec {
  const spec = getEnvSpec(name);
  if (!spec) {
    throw new Error(
      `Unknown environment variable "${name}". Declare it in src/config/env.ts — ` +
        `undeclared variables break the --help output and the drift check.`,
    );
  }
  return spec;
}

function raw(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === '' ? undefined : v;
}

const TRUE_WORDS = ['true', '1', 'yes', 'on'];
const FALSE_WORDS = ['false', '0', 'no', 'off'];

// ── Validation warnings ──────────────────────────────────────────────────────

const warnings: string[] = [];

function warn(message: string): void {
  if (!warnings.includes(message)) warnings.push(message);
}

/** Warnings raised so far by malformed environment values. */
export function getEnvWarnings(): string[] {
  return [...warnings];
}

/** Drop collected warnings (tests). */
export function clearEnvWarnings(): void {
  warnings.length = 0;
}

// ── Strict readers ───────────────────────────────────────────────────────────

export function envString(name: string, fallback?: string): string {
  const spec = specOrThrow(name);
  const value = raw(name) ?? (spec.default !== undefined ? String(spec.default) : undefined);
  if (value === undefined) {
    if (fallback === undefined) throw new Error(`Environment variable ${name} is required but not set`);
    return fallback;
  }
  if (spec.choices && !spec.choices.includes(value)) {
    throw new Error(`Environment variable ${name} must be one of ${spec.choices.join(' | ')} (got "${value}")`);
  }
  return value;
}

export function envInt(name: string, fallback?: number): number {
  const spec = specOrThrow(name);
  const value = raw(name);
  if (value === undefined) {
    if (spec.default !== undefined) return Number(spec.default);
    if (fallback === undefined) throw new Error(`Environment variable ${name} is required but not set`);
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer (got "${value}")`);
  }
  return parsed;
}

export function envFloat(name: string, fallback?: number): number {
  const spec = specOrThrow(name);
  const value = raw(name);
  if (value === undefined) {
    if (spec.default !== undefined) return Number(spec.default);
    if (fallback === undefined) throw new Error(`Environment variable ${name} is required but not set`);
    return fallback;
  }
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be a number (got "${value}")`);
  }
  return parsed;
}

/**
 * Booleans accept 'true'/'1'/'yes'/'on' and 'false'/'0'/'no'/'off'
 * (case-insensitive).
 *
 * Deliberately stricter than `Boolean(process.env.X)`, which treats the string
 * "false" as truthy — the bug behind `CODEYANG_AUTO_VERIFY=false` still
 * enabling verification.
 */
export function envBool(name: string, fallback?: boolean): boolean {
  const spec = specOrThrow(name);
  const value = raw(name);
  if (value === undefined) {
    if (spec.default !== undefined) return Boolean(spec.default);
    if (fallback === undefined) throw new Error(`Environment variable ${name} is required but not set`);
    return fallback;
  }
  const lower = value.toLowerCase();
  if (TRUE_WORDS.includes(lower)) return true;
  if (FALSE_WORDS.includes(lower)) return false;
  throw new Error(`Environment variable ${name} must be a boolean (got "${value}")`);
}

/** Comma-separated list, trimmed, empty entries dropped. */
export function envList(name: string): string[] {
  specOrThrow(name);
  const value = raw(name);
  if (value === undefined) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Read a secret; never logged. */
export function envSecret(name: string, fallback = ''): string {
  specOrThrow(name);
  return raw(name) ?? fallback;
}

// ── Tolerant readers ─────────────────────────────────────────────────────────

/**
 * Tolerant boolean read. Never throws on a malformed value — it records a
 * warning and returns `fallback`.
 *
 * When the variable is unset the `fallback` wins over `spec.default`, so a
 * caller can layer a config-file value underneath the environment
 * (env > config file > default).
 */
export function envBoolOr(name: string, fallback: boolean): boolean {
  specOrThrow(name);
  const value = raw(name);
  if (value === undefined) return fallback;
  const lower = value.toLowerCase();
  if (TRUE_WORDS.includes(lower)) return true;
  if (FALSE_WORDS.includes(lower)) return false;
  warn(`${name}="${value}" is not a boolean; using ${fallback}. Accepted: true/1/yes/on, false/0/no/off.`);
  return fallback;
}

/** Tolerant integer read; see `envBoolOr` for the fallback semantics. */
export function envIntOr(name: string, fallback: number): number {
  specOrThrow(name);
  const value = raw(name);
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    warn(`${name}="${value}" is not an integer; using ${fallback}.`);
    return fallback;
  }
  return parsed;
}

/** Tolerant float read; see `envBoolOr` for the fallback semantics. */
export function envFloatOr(name: string, fallback: number): number {
  specOrThrow(name);
  const value = raw(name);
  if (value === undefined) return fallback;
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) {
    warn(`${name}="${value}" is not a number; using ${fallback}.`);
    return fallback;
  }
  return parsed;
}

/** Tolerant string read; an undeclared `choices` violation warns instead of throwing. */
export function envStringOr(name: string, fallback: string): string {
  const spec = specOrThrow(name);
  const value = raw(name);
  if (value === undefined) return fallback;
  if (spec.choices && !spec.choices.includes(value)) {
    warn(`${name}="${value}" is not one of ${spec.choices.join(' | ')}; using ${fallback}.`);
    return fallback;
  }
  return value;
}
