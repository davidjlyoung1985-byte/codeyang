# Project instructions for AI agents

## Verification scope

**Do not verify or fix against Linux CI.** The maintainer works on Windows and
does not want Linux-only CI failures chased unless explicitly asked.

- Run tests / type checks / lint locally on Windows only.
- Do not use WSL, Docker, or remote runners to reproduce Linux-only failures.
- Do not open Linux CI job logs to diagnose failures.
- A change may still be committed if it is correct on its own merits (for
  example a filename case fix), but do not spin up an environment to prove it.
- If a Linux CI failure is already diagnosed, report the diagnosis without
  spending further steps verifying it.

Rationale: earlier in this repo's history a large amount of effort went into
chasing CI failures that only reproduced on ubuntu runners, while the local
Windows environment could not validate those fixes anyway.

## Self-Improving Mode

Current mode: **Active**

Available modes:
- Passive: Only learn from explicit corrections
- Active: Suggest patterns after 3x repetition
- Strict: Require confirmation for every entry

Memory lives at `~/self-improving/` (Windows: `C:\Users\Ehua\self-improving\`).
Skill source: `skills/self-improving/SKILL.md`. Read it before writing.

### Read before non-trivial work

- Read `~/self-improving/memory.md`
- List what else exists:
  ```powershell
  Get-ChildItem "$env:USERPROFILE\self-improving\domains","$env:USERPROFILE\self-improving\projects" -File -Name -ErrorAction SilentlyContinue
  ```
- Read up to 3 matching files from `domains/`
- If a project is clearly active, also read `projects/<project>.md`
- Do not read unrelated domains "just in case"

### Where to write

- Explicit user correction → `~/self-improving/corrections.md` immediately
- Reusable global rule or preference → `~/self-improving/memory.md`
- Domain-specific lesson → `~/self-improving/domains/<domain>.md`
- Project-only override → `~/self-improving/projects/<project>.md`
- Keep entries short, concrete, one lesson per bullet
- If scope is ambiguous, default to domain rather than global
- After a correction or strong reusable lesson, write it **before** the final response

If inferring a new rule, keep it tentative until human validation.

## Known blockers that need the maintainer

- `npm publish` requires a logged-in npm account (`npm whoami` currently returns
  `ENEEDAUTH`). The local registry is `https://registry.npmmirror.com`, which
  cannot publish, so publishing must use
  `--registry https://registry.npmjs.org`.
