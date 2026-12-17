# Database (`app/lib/database`)

This component owns MariaDB connectivity, connection pooling, transaction boundaries, schema
definitions, type adapters, blob storage, and query observability behind the `@lib/database` entry
point.

## Design Properties

### Pooled, implicitly parallel queries
All standalone queries execute directly against a lazily initialized [MariaDB] connection pool
(capped at 10 concurrent connections, with idle-connection reuse, 10-second query timeouts, and
15-second leak detection). Callers use the shared `db` handle everywhere without managing
connections; concurrent reads and writes parallelize naturally across the pool and queue cleanly
under contention, while builds and startup paths that never touch the database open no sockets.

### Explicit, scoped transactions
Multi-statement atomic operations run inside `db.transaction(async tx => ...)`, which checks out a
single dedicated connection for the lifetime of the callback, commits on return or rolls back on
error, and always returns the connection to the pool. Passing `tx` explicitly keeps transactional
boundaries visible at every call site—making it clear which writes roll back together and which
side effects (such as error logging) intentionally run outside the transaction. Low-level manual
transaction calls on the pool and nested transactions on `tx` are rejected.

```ts
await db.transaction(async tx => {
    const userId = await tx.insertInto(tUsers)
        .set({ ... })
        .returningLastInsertedId()
        .executeInsert();

    await tx.insertInto(tUsersAuth)
        .set({ userId, ... })
        .executeInsert();
});
```

### Type-safe SQL & generated schema
Queries are authored with [ts-sql-query] against table definitions generated directly from the
live MariaDB schema (`npm run sync-db`), so column names, nullability, joins, and projections are
checked at compile time while keeping SQL explicit and parameterized. Empty strings are preserved
as empty strings rather than coerced to `NULL`, and all timestamps are stored and read in UTC.

### Column-level encryption & anonymization
Sensitive columns (such as banking and refund details, integration secrets, SMTP passwords, visitor
ticket names, and external activity contacts) are transparently encrypted at rest through
schema-generated column adapters using authenticated [AES-256-GCM-SIV]. Keys are separated by
functional domain via [HKDF-SHA256] from runtime-only environment secrets, bound via Additional
Authenticated Data to the target table, column, and key version to prevent cross-column ciphertext
substitution, and support versioned key rings for zero-downtime rotation. A compact 1-byte
anonymization sentinel allows encrypted personal columns to be anonymized while retaining
historical financial and operational rows.

### Temporal, binary & text adapters
Date and time columns map directly to [Temporal] (`PlainDate`, `ZonedDateTime`) in UTC rather than
JavaScript `Date`, avoiding implicit local-timezone drift. Binary columns and uploaded assets (such
as avatars and attachments) are handled through dedicated blob adapters and content-addressed
storage helpers, and oversized UTF-8 payloads can be safely truncated to MariaDB's `TEXT` byte
limit without splitting multi-byte characters or surrogate pairs.

### Observability & error isolation
Every query—whether pooled or inside a transaction—is counted for diagnostics and optionally
recorded in a bounded in-memory ring buffer (`APP_DATABASE_QUERY_LOG`) for inspection in the admin
area. Failed queries report to a central error listener wired at server bootstrap, with recursion
guards to ensure database-error logging never cascades into infinite writes; because error logs
write through the pool rather than `tx`, failures inside a rolled-back transaction are still
captured.

### Deterministic unit testing
Unit tests that exercise database-backed logic without a live MariaDB server install an ordered
query mock via `@lib/database/ConnectionMock`. Each test declares the exact query types it expects
and their mocked responses; unexpected queries or unconsumed expectations fail the test, keeping
unit suites fast and self-contained while end-to-end tests exercise a real MariaDB instance.

[AES-256-GCM-SIV]: https://datatracker.ietf.org/doc/html/rfc8452
[HKDF-SHA256]: https://datatracker.ietf.org/doc/html/rfc5869
[MariaDB]: https://mariadb.org/
[Temporal]: https://tc39.es/proposal-temporal/docs/
[ts-sql-query]: https://ts-sql-query.readthedocs.io/
