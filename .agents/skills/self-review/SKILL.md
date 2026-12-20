---
name: self-review
description: >-
  Mandatory pre-check-in code review workflow. Run on every iteration's git diff alongside
  /self-verify before proposing a commit message or committing.
---

# Skill Name: Self-review code changes

## Instructions & Core Logic
You must always self-review your diff before considering an iteration or task complete. If this
review prompts any code edits after `/self-verify` already ran, re-run `npm run verify` afterwards
before checking in. Perform the following analysis:

* **Correctness**: Does the code achieve its stated purpose without bugs or logical errors?
* **Maintainability**: Is the code clean, well-structured, and easy to understand and modify in the
  future? Consider factors like code clarity, modularity, and adherence to established design
  patterns.
* **Readability**: Is the code well-commented (where necessary) and consistently formatted according
  to our project's coding style guidelines?
* **Efficiency**: Are there any obvious performance bottlenecks or resource inefficiencies
  introduced by the changes? Consider that this system generally is very low usage.
* **Security & Privacy**: Are there any potential security vulnerabilities, insecure coding
  practices, unintended PII/secret logging, or internal error leaks?
* **Edge Cases and Error Handling**: Does the code appropriately handle edge cases and potential
  errors?
* **Build-time vs. runtime `process.env` boundary**: Flag any new top-level (module-scope)
  `process.env.APP_*` read or validation that executes during `next build` ("Collecting page data")
  without a `NEXT_PHASE === 'phase-production-build'` guard or lazy initialization.
* **Coolify container contract**: When modifying `Dockerfile`, `.dockerignore`, `next.config.ts`, or
  `tsconfig.json`, verify that a clean container build succeeds without local `.env.*` files,
  preserves `healthcheck.mjs`, does not cause Next.js to auto-mutate
  `tsconfig.json`, and does not drop required packages (such as `ca-certificates` for HTTPS `git`
  clones) via `--no-install-recommends`.

You must prioritise readability and maintainability. Simple, readable code with a low degree of
complexity is strongly preferred. Duplication is frowned upon for this reason, but deduplication
leading to a lot of conditionals is frowned upon more. Optimise for comprehension speed rather than
line count: avoid dense nested ternaries or chained `.reduce()` calls where an `if` chain or `Map`
loop is clearer, and do not inline a helper that gives a domain concept a useful name. Suggest
opportunities to the user.

For every file changed in the current diff (`git diff --name-only`):

* **Cognitive complexity**: Review modified and newly added functions for nested conditionals,
  loops, and branching. Keep new or refactored functions simple, and never introduce a function that
  exceeds `noExcessiveCognitiveComplexity` in `biome.json`.
* **Ratcheting down hotspots**: If you modify an existing high-complexity function, prefer
  extracting small, single-purpose helpers or using early returns to reduce its complexity so the
  project-wide `maxAllowedComplexity` threshold in `biome.json` can be lowered over time.
* **Safe simplification**: Before removing or simplifying unusual code, check `git blame` / commit
  history so you do not undo a past bug fix, edge-case guard, or platform workaround (Chesterton's
  Fence). A pure simplification (`faff:`) pass should not require modifying existing tests; if a
  test breaks, treat it as a signal that behavior changed rather than updating the test.
* **Minimal exports**: Only export types, functions, classes, and constants when they are actually
  imported by another module. Keep the number of exports as small as possible without affecting
  code quality.
* **Code smells & naming**: Flag boolean parameter flags (prefer an options object or separate
  functions), misleading names (such as a `get*` helper that mutates state), and redundant `as`
  type assertions where TypeScript already infers the type. Keep comments that explain *why*, and
  flag or remove superfluous comments that merely restate *what* the code does.
* **Style, architecture & tests**: Verify that all modified and newly added files follow the
  **Coding Style & Architecture** and **Unit Testing Standards** sections of `AGENTS.md` (class
  encapsulation over free-function modules, compact import/destructuring packing, 6-block import
  ordering, formatting, and no change-detector or low-value glue tests).

## React, Next.js & Server-Boundary Checklist
* **Per-request deduplication**: Wrap shared access and data loaders called across layouts and pages
  in `React.cache()` using primitive arguments so lookups run once per render.
* **Parallel work & deferred side effects**: Run independent server reads concurrently with
  `Promise.all()`, and defer non-blocking post-response work (notifications, SMS, analytics, audit
  persistence) with `next/server` `after()`.
* **Minimal RSC serialization**: Never pass internal IDs, hidden records, or unused fields across
  the Server-to-Client boundary. Keep filtering, sorting, and windowing on the server, and avoid
  `'use client'` on stateless components.
* **Avoid client barrels & scope heavy widgets**: Do not re-export client components through barrel
  files that pull unrelated modules into client bundles. Dynamically import heavy third-party client
  widgets (such as calendars or schedulers) strictly on routes that render them.
* **React 19 hooks & effects**: Derive values during render rather than syncing state in effects.
  Use `useEffectEvent` for callbacks inside subscriptions or timers, `useSyncExternalStore` for
  browser or external stores, `useOptimistic` with `useTransition` for immediate mutation feedback,
  narrow primitive effect dependencies, and direct `<Context>` providers (not `<Context.Provider>`).
* **Rendering, state & hot-path hygiene**: Defer mounting collapsed drawers with `mountOnEnter` or
  conditional rendering, avoid resetting open forms during background refreshes, animate transforms
  on HTML wrappers instead of `<svg>` nodes, hoist hot-path regexes, index lookups with `Map`/`Set`
  to avoid quadratic scans, and guard non-boolean `&&` JSX expressions with `!!`.
