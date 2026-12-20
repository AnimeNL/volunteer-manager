# `app/lib/` Library Design & Encapsulation

Code in `app/lib/` is the application's internal library layer. Treat every library in this tree as
a real API: narrow, well-typed, documented, and hard to misuse.

This file supplements the root `AGENTS.md` (which covers general coding style, class encapsulation,
component READMEs, `@lib/cache`, and unit testing).

## Organization: Domains, Sub-Libraries & Utilities

Code in `app/lib/` takes one of four shapes:

* **Domain libraries (`app/lib/<domain>/`)**: Each directory maps to a cohesive domain of
  functionality (such as `auth`, `cache`, `database`, `event`, `log`, `scheduler`, `subscriptions`,
  or `tickets`) with its own public API and internal implementation.
* **Integration sub-libraries (`app/lib/integrations/<service>/`)**: `app/lib/integrations/` is a
  container of independent sub-libraries (`animecon`, `genai`, `smtp`, `twilio`, `weeztix`,
  `yourticketprovider`). Each sub-directory follows the same rules as a domain library, while
  shared integration plumbing (such as `Instrumentation.ts`) lives at the parent level.
* **Single-file utilities (`app/lib/<Utility>.ts`)**: Small, stateless, or single-purpose helpers
  (`DateTime.ts`, `PhoneNumber.ts`, `StringScore.ts`, `Temporal.ts`, etc.) belong at the root of
  `app/lib/`. Do not create a directory until a set of files forms a genuine domain.
* **Test utilities (`app/lib/test/`)**: Shared test factories and spies. Exempt from runtime
  library conventions and never imported from production code.

> Note: A few older directories (`ai/`, `displays/`, `map/`, `reminders/`) and `Content.tsx`
> predate full barrel encapsulation. Do not imitate their missing `index.ts` barrels or legacy
> upward imports into `@app/` / `@components/` when adding or refactoring library code.

## Package Layout: `index.ts` & `README.md`

Every domain library and integration sub-library has two required artifacts:

### `index.ts` (External API)

`index.ts` defines the library's public contract (imported via `@lib/<domain>` or
`@lib/integrations/<service>`).

* **Prefer explicit named exports** (`export type { ... }`, `export { ... }`) over `export *` so
  internal additions never leak into the public surface by accident.
* **Keep `index.ts` thin**: re-export public types, classes, functions, and constants, plus a small
  factory or wiring entry point where appropriate (for example, `createWeeztixClient()`). Keep
  substantive domain logic in internal modules.
* **Split entry points only for runtime boundaries**: Add a sub-barrel
  (`<domain>/<subentry>/index.ts`) only when Next.js or runtime constraints require separating
  surfaces, such as keeping client-safe code out of a `server-only` barrel (`@lib/auth` vs
  `@lib/auth/access`) or isolating `'use server'` Server Actions (`@lib/auth/actions`).

### `README.md` (Human Documentation)

Every domain library (and any non-trivial integration sub-library) includes a `README.md` following
the **Component READMEs** rules in the root `AGENTS.md`: focus on what the library owns, its
design properties, invariants, and tradeoffs, rather than file-by-file manifests or internal
plumbing.

## Encapsulation & Import Boundaries

* **Self-contained dependencies**: Code in `app/lib/` may only import from `@lib` (other
  libraries' public entry points or standalone `@lib/*` utilities), relative paths within the same
  library, Node.js built-ins, and third-party packages. Never import from `@app/`, `@components/`,
  `@proxy/`, or any other path outside `app/lib/`.
* **No deep imports**: Callers outside a library (including other libraries in `app/lib/`) must
  import only from its public entry point(s), never from internal files. Within a library, use
  relative imports (`./...`). Unit tests (`*.test.ts(x)`) and `app/lib/test/` may reach into
  internals when testing internal invariants directly.
* **No React UI components**: `app/lib/` owns domain logic, data access, and infrastructure, not
  UI rendering. Keep React components (`.tsx`) in `app/components/` or route directories instead.
* **Enforce boundaries**: Once a library's public surface is established, lock it down with a
  forbidden rule in `.dependency-cruiser.mjs` (matching `no-auth-deep-imports`) and keep all
  dependencies acyclic (`npm run circular`).
* **Server/client hygiene**: Mark server-only entry points and internal modules that access
  secrets, the database, or Node-only APIs with `import 'server-only'` so accidental Client
  Component imports fail at build time rather than leaking secrets or breaking bundles.

## Interface Design Principles

### Minimize the Observable Surface (Hyrum's Law)

Every exported symbol, return property, error shape, and observable side effect becomes a de facto
contract once callers depend on it. Export the smallest surface callers actually need, and keep
internal state and helpers private (unexported modules, ES `#private` fields).

### Contract First & Clear Types

Design the public types and function signatures before implementing internals.

* Separate input and output shapes where callers provide a subset of what the library produces.
* Use discriminated unions for multi-state outcomes or variants so callers get exhaustive type
  narrowing.
* Do not leak raw database rows, storage encodings, or third-party SDK payloads across a library
  boundary unless exposing them is the library's explicit contract (such as `@lib/database`).

### Consistent Failure Semantics

Choose one failure strategy per library and apply it consistently across its exports rather than
mixing patterns:

* Return `undefined` for expected "not found" or "not configured" lookups.
* Return a typed discriminated union when callers are expected to branch on structured failure
  reasons.
* Throw on invariant violations, programmer errors, or unrecoverable infrastructure failures.

### Validate at Boundaries, Trust Internally

Treat all external input as untrusted: third-party API responses (especially in
`app/lib/integrations/*`), environment variables, raw request payloads, and unvalidated JSON
columns. Parse and validate them (for example with Zod) at the library boundary. Once validated,
internal code inside the library should trust its TypeScript contracts instead of repeating
defensive checks between internal helpers.

### One Canonical Path (One-Version Rule)

Avoid maintaining parallel legacy and new APIs for the same capability inside a library. Prefer
additive, backward-compatible evolution, and migrate callers rather than keeping two versions alive
side by side.

### Make Interfaces Hard to Misuse

* Prefer safe defaults and explicit options objects over positional boolean flags.
* Keep names honest: a `get*`, `is*`, or `has*` function should not mutate state as a side effect.
* For libraries that own asynchronous or retryable side effects (such as `scheduler` or
  `integrations`), make timeout, failure, and idempotency expectations explicit in the contract.
