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

## Known blockers that need the maintainer

- `npm publish` requires a logged-in npm account (`npm whoami` currently returns
  `ENEEDAUTH`). The local registry is `https://registry.npmmirror.com`, which
  cannot publish, so publishing must use
  `--registry https://registry.npmjs.org`.
