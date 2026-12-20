---
name: self-verify
description: >-
  Mandatory pre-check-in verification workflow. Run after finishing code edits in every iteration
  (and re-run after any post-review edit) before proposing a commit message or committing.
---

# Skill Name: Verify code changes

## Instructions & Core Logic
Always verify changes before considering an iteration or task complete. In Windows PowerShell,
invoke `npm.cmd` and `npx.cmd` instead of `npm` and `npx` because PowerShell's script execution
policy blocks `npm.ps1` and `npx.ps1`; in Linux or WSL bash, use `npm` and `npx` directly.

### 1. Unified Static & Unit Verification (Mandatory)
Run `npm run verify` (`npm.cmd run verify` in PowerShell). [`scripts/verify.mjs`](../../../scripts/verify.mjs)
executes four concurrent verification tracks across Windows and Linux and records a passing
working-tree fingerprint in `.git/last-verify.json`:

1. **Build & Type-check** (sequential): `npx next build --experimental-build-mode compile` followed
   by `npx tsc --noEmit` (including test and E2E files). These two steps run sequentially because
   `next build` generates `.next/types/**/*.ts` included by `tsconfig.json`.
2. **Lint**: `npm run lint` (Biome rules, restricted import checks, and
   `complexity/noExcessiveCognitiveComplexity` capped by `maxAllowedComplexity` in `biome.json`).
3. **Unit & component tests**: `npm run test` (Vitest).
4. **Module boundaries & unused code**: `npm run circular` (`dependency-cruiser`) followed by
   `npx --yes knip`.

If `/self-review` prompts any follow-up code edits after `npm run verify` passed, you **must**
re-run `npm run verify` so `.git/last-verify.json` matches the final working tree.

### 2. Diff Complexity Check (Mandatory)
Inspect the files touched in your change (`git diff --name-only`) for cognitive complexity: ensure
you did not push any modified function closer to `maxAllowedComplexity` in `biome.json`, and keep
newly added or refactored functions simple (ideally `<= 15`).

### 3. Live Browser Rendering Check (Conditional)
When you make substantial changes to a React component or route that affect visual rendering:

1. Check whether `.env.development` and a reachable development database are available. If running
   in an unseeded remote VM without a local database, state clearly in your check-in that live
   browser verification could not run.
2. Otherwise, start `npm run dev` with `IsDaemon: true` (if not already running on
   `http://localhost:3000`) and delegate to Antigravity's built-in `browser` subagent to load the
   affected page and confirm no client or hydration errors occur.

## Conditional Docker Build Verification
When the diff touches `Dockerfile`, `.dockerignore`, `next.config.ts`, `tsconfig.json`,
`package.json`, `package-lock.json`, `scripts/healthcheck.mjs`, or top-level (module-scope)
`process.env` reads:

1. Run `docker buildx build --progress=plain .` on Linux/WSL, or
   `wsl docker buildx build --progress=plain .` from Windows PowerShell (add `--no-cache` when
   `Dockerfile` itself changed).
2. Confirm the build exits `0`, does **not** print `reconfigured your tsconfig.json`, and
   completes full `next build` (compilation, TypeScript, page-data collection, and standalone
   output).
3. If `Dockerfile` modified `apt-get` or `git` setup, also verify HTTPS TLS in the `dependencies`
   stage (e.g. `git ls-remote https://github.com/octocat/Hello-World.git HEAD`), and remove any
   temporary image tags created during verification.

## Periodic Minor Release Check
In Antigravity sessions, the `SessionStart` lifecycle hook in `.agents/hooks.json` automatically
checks `.git/last-release-prompt` once per UTC day and injects a system reminder when a weekly
minor release is due. If that reminder was injected (or if `.git/last-release-prompt` does not yet
contain today's UTC `YYYY-MM-DD` date), check whether `expectedMinor > currentMinor` (`floor((now -
v<major>.0.0 tagDate) / 7 days)` with commits since the latest `v<major>.*` tag), record today's
UTC date in `.git/last-release-prompt`, and ask the user alongside your check-in whether they would
like to tag `v<major>.<expectedMinor>.0` via a `self` subagent running `release-minor`.
