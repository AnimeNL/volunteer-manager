<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Directory-Scoped Guidelines

Antigravity only auto-loads `AGENTS.md` files between the current working directory and the
repository root. Before reading or modifying files under any of the paths below, read the matching
`AGENTS.md` (and any ancestor `AGENTS.md` along that path) first:

* `app/**`: `app/AGENTS.md` (React Server Components, database & cache usage, route auth matrix,
  Server Actions, minimal exports)
* `app/admin/**`: `app/admin/AGENTS.md` (`requireAuthentication*`, `<Section>` hierarchy,
  breadcrumbs & `generateMetadata`, `LogBuilder`, dialogs)
* `app/lib/**`: `app/lib/AGENTS.md` (internal library boundaries, `index.ts` & `README.md`
  contracts, failure semantics, validation)
* `app/lib/auth/**`: `app/lib/auth/AGENTS.md` (session, token, passkey, legacy password, and auth
  cache invariants)
* `app/schedule/**`: `app/schedule/AGENTS.md` (Material Design 3 / Material You rules,
  `requireScheduleAccess`, View Transitions, MUI styling & three-tier component hierarchy)

## Coding Style & Architecture

### Class-Encapsulated Objects Over Free-Function Modules

* When a set of operations shares context, state, or a cohesive domain concept (data loaders,
  selectors, services, clients, directories), encapsulate them in a PascalCase class using ES
  `#private` fields (e.g. `DutyBook`, `OpenShiftSelector`, `VolunteerDirectory`, `AccessControl`,
  `WeeztixClient`) rather than creating a camelCase `*Data.ts` or `*Helpers.ts` file of exported
  free functions that repeatedly thread the same context through every parameter list.
* Reserve free functions for genuinely stateless, single-purpose utilities and `'use server'`
  actions.

### Compact Wrapping for Imports and Destructuring

* Never wrap `import { ... }` or destructuring assignments (`const { ... } = ...`) with one
  identifier per line (Prettier style). Pack as many identifiers onto each line as fit within 100
  characters, continuing onto the next line indented by 4 spaces (or placing `from '...'` on the
  next line):

```ts
// Good:
import type { FinancialFilter, FinancialFilterOptions, OrderScanAction, ProviderProduct,
    ProviderProductSales, Purchase } from './Types';
import db, { kFileType, tDutyBook, tDutyBookAttachments, tStorage, tUsers }
    from '@lib/database';

const { action, additionalButtons, defaultValues, onSubmit, submitColor, submitLabel,
    ...dialogProps } = props;

// Avoid:
import {
    FinancialFilter,
    FinancialFilterOptions,
    OrderScanAction,
} from './Types';

const {
    action,
    additionalButtons,
    defaultValues,
} = props;
```

### Formatting, Naming & Imports

* **License header**: Begin every new `.ts`, `.tsx`, and `.mjs` source file with the two-line MIT
  copyright header (`// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.` and
  `// Use of this source code is governed by a MIT license that can be found in the LICENSE file.`),
  followed by a blank line.
* **Layout**: 4-space indentation, single quotes (double in JSX), 100-character line limit
  (exceptions: import statements and URLs in comments), spaces inside non-empty brackets and
  braces (`[ a, b ]`, `{ a, b }`), at most one consecutive blank line, single trailing newline.
  A blank line may be inserted before closing a block when it aids readability (common in React
  hooks, `withContext()`, and `withRowModel()`). Use 100-column `// ----...` dividers when
  separating major logical sections inside large modules.
* **TypeScript & loops**: Do not use TypeScript `enum` (`noEnum` in `biome.json`) or constructor
  parameter properties (`erasableSyntaxOnly` in `tsconfig.json`); use `as const` objects or string
  literal unions and explicit `#private` fields instead. Prefer `for (let index = 0;
  index < items.length; ++index)` over `i++`.
* **Control flow, components & JSX**: Omit braces on single-line `if`/`for` bodies where consistent
  with surrounding code, and place `{` on its own line when a multi-line `if (...)` condition or
  function signature wraps. Accept React component props as a single `(props: ComponentNameProps)`
  parameter (destructuring compactly inside the body when helpful rather than inline in the
  parameter list). In JSX attributes, add spaces inside braces when passing a JSX element
  (`icon={ <SyncIcon /> }`), omit spaces for variables or expressions (`label={relativeTime}`),
  pack short attributes within 100 columns (indentation of wrapped attribute lines is flexible),
  and keep self-closing `/>` at the end of the final attribute line. Avoid ternary expressions
  (`cond ? (...) : (...)`) inside JSX children; use separate `{ !!cond && ... }` / `{ !cond && ... }`
  blocks instead.
* **Naming, JSDoc & inline comments**: Prefix module/class constants with `k`
  (`kDefaultIntervalDays`). Add multi-line `/** ... */` JSDoc above interfaces, functions,
  components, and every property inside interfaces or `withRowModel()` / `withContext()` models
  (referring to React components in angle brackets, e.g. `<DataTable>`). Annotate positional
  boolean, numeric, or ambiguous literal call arguments with inline parameter comments
  (`/* allowVisitors= */ true`, `/* radix= */ 10`) and intentional empty arrays with
  `[ /* none */ ]`. Prefer clear identifiers over comments that restate *what* code does.
* **Import blocks**: List imports at the top of the file in up to six blocks separated by a blank
  line:
  1. External packages (`import 'server-only'` first when present; `node:` protocol required for
     Node built-ins; `import { z } from 'zod/v4'`; `Link` from `@app/LinkProxy`, treated as
     `next/link`; and `'react-hook-form-mui'` directly inside `'use client'` modules to avoid
     client proxy barrels)
  2. `@proxy/*` (e.g. `@proxy/react-hook-form-mui` and `@proxy/react-hook-form-mui-date-pickers`
     when imported directly from React Server Components)
  3. MUI via direct subpath imports (`@mui/material/Box`, `@mui/icons-material/Add`, `@mui/x-*`;
     never barrel-import from `@mui/material` or `@mui/icons-material`). When targeting MUI slots
     in CSS selectors, import exported `*Classes` objects (`chipClasses.icon`) rather than
     hardcoding `.Mui*` class strings
  4. Internal project imports (`@app/*`, `@components/*`, `@lib/*`, and relative `./` or `../`
     paths). When a module is already imported in Block 4, combine its `k*` constants onto that
     same import rather than splitting the module across Block 4 and Block 5
  5. Imports from modules whose **only** imported bindings are `k*` constants
  6. Imports that exclusively pull in Server Actions
  Sort entries within each block in **case-sensitive ASCII order (`A-Z` before `a-z`) by the first
  imported binding name** (not by the `from '...'` path), and order named specifiers inside `{ ... }`
  with PascalCase before camelCase, with two block-level exceptions: `import type` lines come first
  in their block, and the `@lib/database` import containing `db` comes last in Block 4.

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

## Dates, Forms & Validation

* **`Temporal` for dates and times**: Use the global `Temporal` API (`Temporal.ZonedDateTime`,
  `Temporal.PlainDate`, `Temporal.Instant`, `Temporal.Now`) and `@lib/Temporal` helpers across
  server and client code. Reserve `dayjs` strictly for MUI X Date Picker adapters, and avoid
  `new Date()` for domain logic.
* **Zod v4 & Temporal schemas**: Always import Zod from `'zod/v4'` (never `'zod'`), and use
  `kTemporalPlainDate`, `kTemporalPlainDateTime`, and `kTemporalZonedDateTime` from
  `@lib/ZodHelpers` when validating `Temporal` inputs.
* **Boolean form selects**: Always use `<BooleanSelectElement>` from
  `@components/BooleanSelectElement` instead of `react-hook-form-mui`'s `<SelectElement>` for
  boolean dropdown fields.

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
`llms-errors.txt`) rather than relying on training data:

* Table definitions under `app/lib/database/scheme/` are generated from `ts-sql.scheme.yaml`
  (`node scripts/ts-sql.build.mjs --from-schema`). Ask before modifying `ts-sql.scheme.yaml`, and
  never hand-edit generated scheme files directly.
* In MariaDB `onConflictDoUpdateSet` upserts, reference inserted column values via
  `valuesForInsert()`.

## Git Commit Identity (Remote Agents)

Remote agents and cloud sandboxes often ship with a default `/etc/gitconfig` such as
`noreply@github.com`, which GitHub attributes to its `web-flow` account. Before creating any
commits, verify `git config user.name` and `git config user.email`, and ensure they are set to the
user's actual Git identity (e.g., matching recent commits on `main` or the user's GitHub profile
via `gh api user`).

## Uncommitted Changes Between Steps

Only track and care about uncommitted changes you made yourself earlier in the conversation, and
ignore all other pre-existing or external uncommitted changes in the working tree (never revert,
stage, or ask about them). Before moving on to the next step in a conversation, check whether your
own earlier changes are still uncommitted; if they have not been committed to Git and the new
request is not an obvious iteration or follow-up on the current step, ask the user for confirmation
of their intentions (e.g. whether they meant to commit first or want to combine the changes) before
proceeding.

## Security-Sensitive Changes (Ask First)

Ask for explicit confirmation from the user before implementing changes that expand the security
or privacy surface, including:

* Adding or modifying authentication flows, session handling, or authorization logic.
* Storing or collecting new categories of personal or sensitive data (PII, financial data).
* Adding new external service or third-party API integrations (especially those receiving PII).
* Adding file upload handlers or changing CORS, CSP, or rate-limiting configuration.
* Granting elevated permissions, roles, or broadening existing permission scopes.

## Planning & Iteration Granularity

When writing a technical plan for multi-part work:

* **Keep iterations small and single-concern**: Split work into small, independently reviewable and
  verifiable commits, typically one cohesive concern per iteration (e.g., adding settings,
  extending a data-layer API, introducing a pure helper with tests, adding a UI primitive, wiring
  up a route) rather than bundling multiple layers into a few large commits.
* **Cap commits at 150–250 LOC**: Target **150–250 LOC at most per commit**. Keep pure file
  moves/renames in their own dedicated commit with no behavioural edits so Git rename detection
  stays clean and reviewers do not have to hunt for logic changes inside moved files. Split any
  step that would exceed this budget into smaller independently verifiable commits before writing
  code.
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

Prefer fewer, high-value tests that verify real invariants over large, mechanical test suites.
Adding a thin HTTP client method, simple database query, Zod schema, or Server Action wrapper
defaults to **no new unit test** unless it introduces non-trivial branching, transformation, or a
security/privacy boundary.

* **Core testing philosophy**:
  * **Test behavior and invariants, not implementation details**: Test public APIs for security
    and authorization boundaries, privacy/anti-leakage rules, XSS/URI sanitization, and
    non-trivial domain logic (scheduling/clash/priority rules, DST/rollover boundaries, TOCTOU
    races, cooldowns, cache invalidation, complex regexes).
  * **Keep tests fast, deterministic, and focused**: Make failures obvious with clear test names
    and targeted assertions that explain *why* a failure matters.
  * **Minimize mocking**: Mock external services, network boundaries, or slow dependencies only
    when necessary; do not mock internal business logic just to wire a test together.
* **Patterns to prefer**:
  * **One behavior per test**: Keep each test focused on a single scenario rather than cramming
    unrelated assertions together.
  * **Lean, real fixtures and factories**: Use `app/lib/test/` (`buildTestEventState`,
    `buildTestEvent`, `zdt`, `ms`, `spyOnRecordedLogs`, `spyOnAuthUser`, `spyOnInvalidateCache`)
    and pass real `EventState`/`AccessControl`/`VolunteerAccess` instances. Extract small local
    factory functions for repeated test data instead of duplicating setup or casting with `as any`
    / `as unknown as ...`.
  * **Explicit async handling**: Always `await` promises and avoid dangling async callbacks.
* **Anti-patterns to avoid**:
  * **Change-detector / mirror tests**: Tests that mock `fetch`, `db`, or a collaborator to return
    a fixture and then assert the method returned that fixture and called the mock with the exact
    URL, headers, or SQL string.
  * **Low-value glue tests**: Testing trivial helpers (`groupBy`, one-line ternaries, clamps,
    optional-chaining guards, DTO pass-throughs), re-testing rules already covered by lower layers
    (`ShiftIndex`, `VolunteerAccess`, `AccessControl`), testing private helpers directly, overusing
    snapshots for complex objects/DOM, or faking browser layout/touch APIs in jsdom.
  * **Flaky tests**: Tests depending on real wall-clock time, network access, or uncontrolled
    global state.

## Writing Style

* Write all new user-facing UI copy, comments, and documentation in **British English** (e.g.
  `colour`, `visualise`, `behaviour`, `organisation`, `cancelled`), keeping code symbol spelling
  consistent with surrounding modules and third-party APIs.
* Use typographic curly apostrophes and quotation marks (`’`, `‘`, `“`, `”`) in new user-facing
  prose rather than straight ASCII quotes (`'`, `"`) or HTML entities (`&apos;`, `&#39;`, `&ldquo;`,
  `&rdquo;`).
* Do not use em-dashes in documentation, code comments, UI copy, or responses. Use commas,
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
