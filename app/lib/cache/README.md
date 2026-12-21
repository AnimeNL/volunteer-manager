# Server-Side Cache (`app/lib/cache`)

This component owns typed in-process server-side caching, cached event and team lookups (`getEvent` and `getTeam`), and declarative scope-based invalidation (`invalidateCache`).

## Design Properties

### Descriptor-driven, bounded caches
Every cache is declared upfront with typed parameters, typed contents, explicit time-to-live (TTL) and capacity limits, and a mandatory invalidation policy. Policies are either scope-driven (mapping domain mutation scopes to targeted evictions) or explicitly classified as write-through, content-addressed, TTL-only, or manual, making cache lifetimes and freshness expectations auditable in one place.

### Concurrent miss coalescing
Callers populate caches through `getOrInsert()`, which tracks in-flight population promises per cache key so concurrent misses share a single database or upstream read. If a mutation invalidates that key while the read is still in flight, the pending write is discarded on settlement rather than repopulating stale data.

### In-memory identity resolution on invalidation
Event and team caches can be invalidated by either numeric ID or URL slug. When a mutation provides only one half of an `{ eventId, eventSlug }` or `{ teamId, teamSlug }` pair, `invalidateCache()` resolves the missing identifier purely from in-memory caches (`UrlSlugs`, `EventCache`, and `TeamCache`) so invalidation never issues extra database queries.

### Lazy diagnostics
Cache entries compute approximate memory footprints lazily when inspected by the admin cache diagnostics pages, avoiding serialisation overhead on normal reads and writes.

## Comparisons

### Next.js `'use cache'`
Next.js’s `'use cache'` directive requires serialisable return values and couples caching semantics to framework-specific `cacheLife()` and `cacheTag()` primitives. Keeping `@lib/cache` in-house avoids framework lock-in, allows caching rich in-memory domain objects (such as `EventState` indexes and `AccessControl` instances), and gives deterministic synchronous invalidation across related caches.

### Distributed caches (e.g. Redis)
A shared cache like Redis enables multi-instance coherence across horizontally scaled containers, at the cost of network serialisation overhead and an extra runtime dependency. Because the Volunteer Manager runs as a single-instance deployment, an in-process cache provides zero-latency reads (including non-serialisable objects) and operational simplicity, with the tradeoff that state is local to the Node.js process.
