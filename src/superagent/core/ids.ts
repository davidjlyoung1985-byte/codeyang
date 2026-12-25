/**
 * Ported from deepseek-ai/dsh-superagent-prototype — src/core/ids.ts
 * https://github.com/deepseek-ai/dsh-superagent-prototype (MIT, Copyright (c) 2026 DeepSeek Harness Team).
 * Kept diff-identical to upstream apart from import specifiers (`.ts` -> `.js`); see ../ATTRIBUTION.md
 */
/** Stable content-derived identifiers; equal inputs always produce the same id. */
import { createHash } from 'node:crypto';
export function key(...values: string[]): string {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}
