# Agent Guidelines (`app`)

## Use of React Server Components
Pages and layouts should be React Server Components (no `'use client'` at the top). Type page and
layout signatures with Next.js 16's global `PageProps<'/route'>` and `LayoutProps<'/route'>`
helpers rather than hand-written `params` interfaces. Each page and layout must begin with an
access check, unless it's a public page (for example in the `/welcome` directory).

## Route Areas & Authentication
Choose the authentication entry point that matches the route tree:

* `app/admin/**`: `requireAuthentication*()` from `@lib/auth` (requires administrative access; see
  `app/admin/AGENTS.md`).
* `app/schedule/[event]/**`: `requireScheduleAccess(eventSlug)` (or
  `requireVolunteerAuthentication*()` from `@lib/auth` on non-event `app/schedule/**` routes; see
  `app/schedule/AGENTS.md`).
* `app/(registration)/**`: Public and volunteer account/application flows; use
  `getAuthenticationContext()` where visitor rendering is supported, and pass
  `/* allowVisitors= */ true` to `executeServerAction()` only when unauthenticated submissions are
  intentional.
* `app/(tools)/**`: Purpose-built operational endpoints (`display`, `exports`, `rcs-verify`,
  `statusz`); verify the route's dedicated session, device/display token, or export grant.
* `app/api/**` & `app/blob/**`: Route handlers (`route.ts`); begin every exported HTTP method with
  explicit user authorization, shared-secret / webhook signature verification, or verified
  intentional public access with safe response headers.
* `app/welcome/**`: Public landing and placeholder pages (`getAuthenticationContext()` when
  tailoring signed-in state).

## Database access
Code interacting with the database must do so using `db` from `@lib/database`. Standalone queries
run directly against `db` (implicitly parallelized across the connection pool). When multiple
statements must execute atomically on a single connection, use `db.transaction(async tx => ...)`
and run all transactional queries against `tx`.

Prefer soft deletes (`*Deleted` timestamp columns set to `db.currentZonedDateTime()` and filtered
with `*Deleted.isNull()` on reads) over `db.deleteFrom()`. Hard deletes are reserved strictly for
ephemeral, session, or join tables that do not carry a `*Deleted` column.

## Cached event and team data
Prefer `getEvent()` and `getTeam()` from `@lib/cache` over manual database queries when obtaining
event or team metadata:

* When data is missing from `CachedEvent` or `CachedTeam`, ask the user whether it should be added.
* When neither is an option, ask the user for confirmation on whether a manual database query is
  preferred over another approach, and consider one or two alternatives.

## Cache invalidation
When a mutation modifies cached domain state, always call `invalidateCache()` from `@lib/cache`
with the matching domain scope from `InvalidationScopes.ts` instead of clearing individual caches
directly via `Cache.getInstance(...).clear()` or `.delete()`. Every cache descriptor in
`CacheDescriptors.ts` declares its own invalidation policy.

## Server Actions
Convention is to add a local `FeatureActions.ts` (where "Feature" is the name of the page you're
editing) with a top-level `'use server';` directive. Each Server Action should:

1. Define an unexported `const k<ActionName>Data = z.object({ ... })` schema from `'zod/v4'`
   immediately above the action (using `@lib/ZodHelpers` transformers where applicable, or
   `kNoDataRequired` from `@lib/serverAction` when no input payload is expected).
2. Wrap the Server Action implementation itself in `executeServerAction()` to run our access and
   security checks.
3. Lead the implementation with an applicable authentication check.

Positional and `.bind()` arguments on exported Server Actions are sent over the wire in plaintext
(unlike inline `'use server'` closures) and may be tampered with by a caller. Never bind secrets or
privilege flags, validate non-trivial bound inputs, and always scope child-ID queries to the
authorized event or team.

It should be rare for a Server Action to not write a log message. Ask the user for confirmation when
this is omitted.

## Minimal Exports
Only export types, interfaces, functions, classes, and constants that are imported by another
module. Do not add `export` to types or interfaces that are only used within their own file.
