---
name: release-minor
description: >-
  Bumps the project's minor version, runs full verification including E2E tests and dependency
  audit, commits, and tags the new minor release. Only invoke after explicit user confirmation.
---

# Skill Name: Release a new minor version

## Instructions & Core Logic
Use this skill to cut a new weekly minor release (`<major>.<minor>.0`) after the user confirms they
want to tag one. In Windows PowerShell, invoke `npm.cmd` and `npx.cmd` instead of `npm` and `npx`
because PowerShell's script execution policy blocks `npm.ps1` and `npx.ps1`; in Linux or WSL bash,
use `npm` and `npx` directly.

### 1. Pre-flight Checks
Before running tests or modifying any files, verify all of the following:

1. **Clean working tree**: Run `git status --porcelain`. If the output is non-empty, stop
   immediately and report back without modifying any files so uncommitted work is never swept into
   the release commit.
2. **Determine target version**:
   * Read `"version"` (`<major>.<currentMinor>.0`) from `package.json`.
   * Look up the creation date of `v<major>.0.0`:
     `git for-each-ref --format="%(creatordate:iso-strict)" refs/tags/v<major>.0.0`
   * Compute `expectedMinor = floor((now - tagDate) / 7 days)`.
   * Verify `expectedMinor > currentMinor` and that `refs/tags/v<major>.<expectedMinor>.0` does not
     already exist. If the version is already up to date or the tag exists, stop and report back.
3. **Commits since last release**: Verify there is at least one commit since the most recent
   `v<major>.*` tag (`git rev-list <lastTag>..HEAD --count`). If zero, stop and report back.
4. **Git identity**: Verify `git config user.name` and `git config user.email` are set to the user's
   actual Git identity (per `AGENTS.md`).

### 2. Full Verification
Run the full verification suite **before** bumping the version so the working tree stays clean if
anything fails:

1. **Static checks, unit tests, and E2E tests**: Run `npm run verify -- --with-e2e`
   (`npm.cmd run verify -- --with-e2e` in PowerShell). This runs `next build --experimental-build-mode compile`,
   `tsc --noEmit`, `npm run lint`, `npm run test`, `npm run circular`, `npx --yes knip`, and
   `npm run test:e2e`, and prints the formatted `Release commit statistics` block (`M:SS` durations
   and comma-separated counts).
2. **Dependency audit**: Run `npm audit` (`npm.cmd audit` in PowerShell). Triage any `high` or
   `critical` findings by reachability (runtime vs. build/test) and actionability. Ignore findings
   that are low/moderate, unreachable in production, or not actionable (e.g., transitive
   dependencies with no safe upstream fix); a non-zero exit code from `npm audit` only blocks the
   release when an actionable, reachable `high` or `critical` vulnerability is present. Never run
   `npm audit fix --force` automatically.

If step 1 fails, or step 2 finds an actionable, reachable `high` or `critical` vulnerability, stop
immediately and report the exact failure output to the caller. Do **not** bump the version, commit,
or create a tag.

### 3. Bump, Commit, and Tag
Only after every verification step passes:

1. Bump `package.json` and `package-lock.json` without creating a tag yet:
   `npm version <major>.<expectedMinor>.0 --no-git-tag-version`
2. Stage `package.json` and `package-lock.json` and commit using the statistics printed by
   `npm run verify -- --with-e2e`:

   ```text
   faff: Release v<major>.<expectedMinor>.0

   Build time: <M:SS> minutes (no issues)
   Next.js routes: <count>
   Lint: Passed <files> files in <M:SS> minutes
   E2E tests: Passed <passed>/<total> tests in <M:SS> minutes
   Vite tests: Passed <passed> tests in <M:SS> minutes
   Knip: Passed in <M:SS> minutes
   Circular dependencies: Passed in <M:SS> minutes
   ```

3. Create the local annotated tag:
   `git tag -a v<major>.<expectedMinor>.0 -m "Release v<major>.<expectedMinor>.0"`
4. Do **not** run `git push` or push tags to any remote.

### 4. Report Back
Return a concise summary containing the released version, commit SHA, tag name, and verification
outcomes.
