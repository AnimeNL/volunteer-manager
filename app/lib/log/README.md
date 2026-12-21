# Audit Logging (`app/lib/log`)

This component owns structured, strongly typed audit logging (`LogBuilder`) for domain and administrative mutations across the application.

## Design Properties

### Typed log descriptors
Every loggable event is declared in a central descriptor map that binds its event name to a required parameter shape. Callers cannot emit malformed or untyped audit entries: missing or mismatched parameters fail at compile time.

### Fluent attribution and automatic diff filtering
Callers attach an initiator user, an optional affected user, severity, and an optional `condition` guard through a fluent builder. When recording before-and-after field changes via `withDiff()`, unchanged pairs are automatically stripped so audit logs capture only actual mutations.

### Deferred post-response persistence
By default, `record()` schedules database insertion via Next.js’s `after()` hook so audit persistence does not add latency to user-facing requests or Server Actions. Callers running outside a Next.js request context (such as background scheduler tasks) or requiring blocking persistence use `recordImmediately()` instead.

## Boundaries

### `@lib/log` vs `@lib/ErrorLog`
`@lib/log` records intentional domain and administrative audit trails (who changed what, for whom, and with what diff). Unexpected runtime exceptions, uncaught rejections, and failed database queries belong in `@lib/ErrorLog` instead.
