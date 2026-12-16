---
name: self-verify
description: Explains how to verify changes prior to considering a task complete.
---

# Skill Name: Verify code changes

## Instructions & Core Logic
You must always verify code changes before considering a task complete. In this project, three steps
are mandatory, one step is optional.

When running commands in PowerShell on Windows, always invoke `npm.cmd` and `npx.cmd` instead of
`npm` and `npx` (e.g. `npm.cmd run test`, `npx.cmd tsc ...`) because PowerShell's script execution
policy blocks `npm.ps1` and `npx.ps1`.

1. You must build (`npx next build --experimental-build-mode compile`) and type-check
   (`npx tsc --noEmit`, which includes test and E2E files) the code sequentially, and verify that
   both complete successfully. This is expected to take approximately 10 seconds.
2. You must test the code (`npm run test`) and verify that there are no tests that have started
   failing due to your changes. This is expected to take approximately 10 seconds.
3. You must lint the code (`npm run lint`) and verify that there are no lint failures due to your
   changes. This includes Biome's `complexity/noExcessiveCognitiveComplexity` check configured in
   `biome.json` (currently capped at `141` and ratcheted down over time). This is expected to take
   approximately 5 seconds.
4. Inspect the files touched in your change (`git diff --name-only`) for cognitive complexity:
   ensure you did not push any modified function closer to the `biome.json` limit, and aim to keep
   newly added or refactored functions simple (ideally <= 15).

These three steps may run in parallel.

When you've made substantial changes to a React component or something that may affect rendering of
the page, it's imperative that you also confirm the page loads successfully in a browser. In this
case, you must run the development server (`npm run dev`) if it's not running already, which will
serve the application on "http://localhost:3000". Load the appropriate page, and use Chrome's MCP to
confirm that no (client) errors are seen.

## Conditional Docker Build Verification
When the diff touches `Dockerfile`, `.dockerignore`, `next.config.ts`, `tsconfig.json`,
`package.json`, `package-lock.json`, `healthcheck.mjs`, or top-level (module-scope) `process.env`
reads:

1. Run `wsl docker buildx build --progress=plain .` (add `--no-cache` when `Dockerfile` itself
   changed).
2. Confirm the build exits `0`, does **not** print `reconfigured your tsconfig.json`, and
   completes full `next build` (compilation, TypeScript, page-data collection, and standalone
   output).
3. If `Dockerfile` modified `apt-get` or `git` setup, also verify HTTPS TLS in the `dependencies`
   stage (e.g. `git ls-remote https://github.com/octocat/Hello-World.git HEAD`), and remove any
   temporary image tags created during verification.

## Periodic Minor Release Check
At most once per UTC day, check whether the project is due for a weekly minor release:

1. Check `.git/last-release-prompt`. If it exists and contains today's UTC date (`YYYY-MM-DD`),
   skip the rest of this section.
2. Read `"version"` (`<major>.<currentMinor>.0`) from `package.json` and look up the tag date of
   `v<major>.0.0` via:
   `git for-each-ref --format="%(creatordate:iso-strict)" refs/tags/v<major>.0.0`
3. Compute `expectedMinor = floor((now - tagDate) / 7 days)`.
4. If `expectedMinor > currentMinor` and there are commits since the latest `v<major>.*` tag:
   * Write today's UTC date (`YYYY-MM-DD`) to `.git/last-release-prompt` so the user is not prompted
     again today.
   * At the end of your response (alongside the proposed commit message), ask the user whether they
     would like to tag `v<major>.<expectedMinor>.0` once their current changes are committed (and/or
     all planned iterations are finished).
   * If the user confirms, spawn a sub-agent (`self`) to execute the `release-minor` skill.
