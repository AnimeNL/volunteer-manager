---
name: self-review
description: Explains how to self-review changes prior to considering a task complete.
---

# Skill Name: Self-review code changes

## Instructions & Core Logic
You must always self review your code before considering a task complete. In this project, the
following analysis must be performed:

* **Correctness**: Does the code achieve its stated purpose without bugs or logical errors?
* **Maintainability**: Is the code clean, well-structured, and easy to understand and modify in the
  future? Consider factors like code clarity, modularity, and adherence to established design
  patterns.
* **Readability**: Is the code well-commented (where necessary) and consistently formatted according
  to our project's coding style guidelines?
* **Efficiency**: Are there any obvious performance bottlenecks or resource inefficiencies
  introduced by the changes? Consider that this system generally is very low usage.
* **Security**: Are there any potential security vulnerabilities or insecure coding practices?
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
leading to a lot of considtionals is frowned upon more. Suggest opportunities to the user.

For every file changed in the current diff (`git diff --name-only`):

* **Cognitive complexity**: Review modified and newly added functions for nested conditionals,
  loops, and branching. Keep new or refactored functions simple, and never introduce a function that
  exceeds `noExcessiveCognitiveComplexity` in `biome.json`.
* **Ratcheting down hotspots**: If you modify an existing high-complexity function, prefer
  extracting small, single-purpose helpers or using early returns to reduce its complexity so the
  project-wide `maxAllowedComplexity` threshold in `biome.json` can be lowered over time.
* **Minimal exports**: Only export types, functions, classes, and constants when they are actually
  imported by another module. Keep the number of exports as small as possible without affecting
  code quality.

You must match the coding and style conventions of the existing project. Some specific rules:

* Lines must not exceed 100 characters in length. Exceptions are import statements and URLs in
  comments. When wrapping lines, prefer the consistent and most readable approach. Files never have
  more than a single consecutive blank line, and end with a single newline.
* When it helps readability, occasionally a blank line is inserted before closing a block. This is
  particularly common in (but not exclusive to) React hooks, `withContext()` and `withRowModel()`.
* Prefer clear function, method and variable naming over comments.
* Match comment use of existing code, but suggest to the user when it seems superfluous.
* Avoid conditional ternary expressions (`condition ? (...) : (...)`) inside JSX children. Use
  separate short-circuit `&&` blocks (`{ !!condition && ... }` / `{ !condition && ... }`) instead.

Imports are always listed at the top of the file. They're organised in up to six separate blocks
separated by an extra blank line:

1. All other imports
2. Imports from @app/components/proxy (such as `react-hook-form-mui`)
3. Imports from MUI: Material UI, Material Icons and MUI X
4. Imports from our own code
5. Imports that exclusively pull in constants that start with a "k"
6. Imports that exclusively pull in Server Actions

THERE IS ONE EXCEPTION: Imports of `Link` from `@app/LinkProxy` should be treated as if they are
an import from `next/link`. This is a workaround caused by a Next.js issue. Consider them block 1.

All entries within a block are strictly alphabetised, with two exceptions: first, type-only imports
in a block come before all others, and second, the import from "@lib/database", when it includes the
`db` symbol, comes last in the block.

When wrapping long import statements, pack as many specifiers onto each line as fit within ~100
characters (continuing onto the next line indented by 4 spaces, or placing `from '...'` on the next
line). Never format imports with one specifier per line.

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
