<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Using Next.js `Link` with MUI Components in Server Components

When passing Next.js `Link` to a MUI Client Component (such as `<MuiLink component={Link}>` or
`<Button LinkComponent={Link}>`) from a React Server Component, always import `Link` from
`@app/LinkProxy` (`app/LinkProxy.ts`) instead of `next/link`:

```tsx
import Link from '@app/LinkProxy';
import MuiLink from '@mui/material/Link';

<MuiLink component={Link} href="...">Label</MuiLink>
```

Importing directly from `next/link` fails at runtime with
`Functions cannot be passed directly to Client Components` in Next.js 16+. Treat `@app/LinkProxy`
as a block-1 import (as if it were `next/link`).

## React Compiler

The React Compiler is enabled (`reactCompiler: true` in `next.config.ts`) and handles memoization
automatically. Do not add manual `useMemo()`, `useCallback()`, or `React.memo()` wrappers in new or
modified code unless there is a concrete, verified reason the compiler cannot handle (such as a
third-party library requiring a specific reference identity guarantee). Write idiomatic React that
follows the Rules of React (no mutating props, state, or hook values during render) so the compiler
can optimize components safely.

## Caching Strategy (`@lib/cache` over Next.js `'use cache'`)

`@lib/cache` (`app/lib/cache/`) is the primary server-side caching layer for the Volunteer Manager.
Broadly adopting Next.js's caching primitives (`'use cache'`, `cacheLife()`, `cacheTag()`) is an
explicit non-goal in order to avoid framework lock-in:

* Keep existing `@lib/cache` caches in `@lib/cache`, even when their payloads are serializable and
  could hypothetically be replaced by `'use cache'`.
* Prefer adding new application caches to `@lib/cache` (`CacheDescriptors.ts`) rather than
  introducing new `'use cache'` scopes.

## Database Queries (`ts-sql-query`)

This project uses `ts-sql-query` v2 with MariaDB (`app/lib/database/`), which differs significantly
from v1. Before writing non-trivial queries, custom fragments, custom data types, or database error
handling, consult the version-matched documentation bundled in `node_modules/ts-sql-query/AGENTS.md`
and its task-focused MariaDB guides in `node_modules/ts-sql-query/llms/` (such as
`llms-queries-mariadb.txt`, `llms-aggregates-mariadb.txt`, `llms-mutations-mariadb.txt`, and
`llms-errors.txt`) rather than relying on training data.

## Git Commit Identity (Remote Agents)

Remote agents and cloud sandboxes often ship with a default `/etc/gitconfig` such as
`noreply@github.com`, which GitHub attributes to its `web-flow` account. Before creating any
commits, verify `git config user.name` and `git config user.email`, and ensure they are set to the
user's actual Git identity (e.g., matching recent commits on `main` or the user's GitHub profile
via `gh api user`).

## Uncommitted Changes Between Steps

Before moving on to the next step in a conversation, check whether the working tree still has
uncommitted changes from the previous step. If those changes have not been committed to Git and
the new request is not an obvious iteration or follow-up on the current step, ask the user for
confirmation of their intentions (e.g., whether they meant to commit first or want to combine the
changes) before proceeding.

## Planning & Iteration Granularity

When writing a technical plan for multi-part work:

* **Keep iterations small and single-concern**: Split work into small, independently reviewable and
  verifiable commits, typically one cohesive concern per iteration (e.g., adding settings,
  extending a data-layer API, introducing a pure helper with tests, adding a UI primitive, wiring
  up a route) rather than bundling multiple layers into a few large commits.
* **Estimate LOC per iteration**: Include a rough estimated LOC delta (e.g. `~45 LOC`) for each
  planned iteration so commit scope is visible upfront and oversized steps can be split before
  writing code.

## Component READMEs

Component `README.md` files (such as `app/lib/auth/README.md` and `app/lib/database/README.md`) are
written for humans, not machines. Follow the style and structure of `app/lib/auth/README.md`:

* Keep them concise and reasonably high-level, focusing on the **what** and **why** (responsibilities,
  design properties, guarantees, and tradeoffs/comparisons) rather than the **how**.
* Avoid file-by-file manifests, internal class/field names, implementation plumbing (such as
  `globalThis` wiring), Mermaid diagrams, or boilerplate code snippets that go stale as code
  evolves.

## Deployment Environment

Production deployments run on **Coolify**. Any changes affecting Dockerfiles, container build or
runtime configuration, environment variables, health checks, or deployment setup must take
Coolify's conventions and constraints into account.

## Unit Testing Standards

* **Test invariants, not glue**: Write unit tests for security/authorization boundaries,
  privacy/anti-leakage rules, XSS/URI sanitization, and non-trivial domain logic
  (scheduling/clash/priority rules, DST/rollover boundaries, TOCTOU races, cooldowns, cache
  invalidation, complex regexes).
* **Skip low-value tests**: Do not unit-test trivial helpers (`groupBy`, one-line ternaries,
  clamps, optional-chaining guards, DTO pass-throughs), re-test rules already covered by lower
  layers (`ShiftIndex`, `VolunteerAccess`, `AccessControl`), echo mocked return values, or fake
  browser layout/touch APIs in jsdom.
* **Keep fixtures lean and real**: Use `app/lib/test/` (`buildTestEventState`, `buildTestEvent`,
  `zdt`, `ms`, `spyOnRecordedLogs`, `spyOnAuthUser`, `spyOnInvalidateCache`) and pass real `EventState`/`AccessControl`/`VolunteerAccess`
  instances instead of hand-rolling index constructors, `as unknown as EventState` stubs, or
  copy-pasted `vi.mock` blocks. Extract 1-line local factories for repeated test rows/shifts.

## Writing Style

Do not use em-dashes in documentation, code comments, UI copy, or responses. Use commas,
parentheses, colons, or separate sentences instead.

## Specialised Skills

Project-specific skills live in `.agents/skills/`. Load and follow the matching skill whenever a
request fits its trigger:

* **`visualise-ui-proposals`** (`.agents/skills/visualise-ui-proposals/SKILL.md`): Use whenever
  proposing new UI, redesigning existing components, or when the user asks to visualise design
  variants or options before implementation. Produces interactive HTML mockups via `generative_ui`
  matching the target design system with realistic domain data and per-variant complexity
  estimates, then waits for selection.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
