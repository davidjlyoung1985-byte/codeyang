[**codeyang v2.0.1**](../README.md)

***

[codeyang](../README.md) / EnvKind

# Type Alias: EnvKind

> **EnvKind** = `"string"` \| `"int"` \| `"float"` \| `"bool"` \| `"list"` \| `"secret"`

Defined in: [src/config/env.ts:20](https://github.com/davidjlyoung1985-byte/codeyang/blob/951e5b1fd337888f1ecced4022eabc0b263dfeb3/src/config/env.ts#L20)

Environment variable registry — the single source of truth.

Every `process.env[...]` read in `src/` must be declared here. That invariant
is enforced by `src/config/env-drift.test.ts`, which scans the source tree and
fails when a variable is read without being declared, or declared without
being read.

Why this exists: `src/config/index.ts` claimed to be "unified configuration
that replaces scattered process.env access", but it declared 25 names of which
5 were wrong (`CODEYANG_WATCH_MODE` instead of `CODEYANG_WATCH`,
`CODEYANG_PLANNER_ENABLED` instead of `CODEYANG_PLANNER`, …) and it covered
only 15 of the 61 variables actually read across 27 files. The `--help` text
listed 8. Nothing could enumerate the real surface.

This module is data-only so it stays importable from tests and from the
`--help` renderer without side effects.
