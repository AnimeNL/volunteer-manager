# Event State (`app/lib/event`)

This component maintains a permanent, time-agnostic, permission-neutral in-memory snapshot of an
event's operational state — program (areas, locations, activities, timeslots), teams and roles,
participating volunteers (with availability preferences and exceptions), shifts, and scheduled
assignments — accessed via `getEventState()` from `@lib/event`. It powers synchronous point-in-time
and lateral lookups without re-querying the database or baking viewer permissions or clock offsets
into the cache.

## Caching & Invalidation

### Five-slice cache architecture
Each event lives permanently in `@lib/cache` (`EventState`), coordinated by `EventStateStore` over
`EventStateCacheEntry` instances and an injectable `EventStateDataSource` (`EventStateLoader` in
production). State is split into five reloadable slices aligned with database write boundaries:
`program` (`activities`, `activities_areas`, `activities_locations`, `activities_timeslots`),
`teams` (`events_teams`, `teams`, `roles`, `teams_visibility`), `volunteers` (`users_events`,
`users`, `storage`, `users_events_preferences_availability`), `shifts` (`shifts`,
`shifts_categories`), and `schedule` (`schedule`). Derived indexes form a DAG: `program` and
`teams` are roots; `volunteers` depends on `teams`; `shifts` depends on `program` and `teams` (for
location/area resolution); `schedule` depends on `shifts` and `volunteers`; and each volunteer's
`AvailabilityTimeline` depends on event boundary settings, preferences/exceptions, and scheduled
shifts.

### Lazy partial invalidation & rebuild coalescing
Mutations invalidate through `invalidateCache()` from `@lib/cache` (`event.program`, `event.teams`,
`event.volunteer`, `event.shifts`, `event.schedule`, `settings`, etc.). Narrow scopes mark only the
affected slice(s), single volunteer ID, or boundary-hour settings dirty on `EventStateCacheEntry`
without issuing database queries; broad scopes (`event`, `event.identity`) evict the entry. On the
next `getEventState()` read, `ensureFresh()` reloads only dirty slices, coalesces concurrent
reloads onto a single in-flight promise to prevent stampedes, and rebuilds only affected indexes.

### Facets & half-open interval semantics
`EventState` exposes immutable domain facets — `program` (`ProgramIndex`), `shifts` (`ShiftIndex`,
including next-shift and handover/relief lookups), and `volunteers` (`VolunteerIndex`, including
compiled timelines and rosters) — plus `at(time)` (`EventStateAtTime`), which binds a
`Temporal.ZonedDateTime` or `Temporal.Instant` once per request for ergonomic point-in-time and
lateral queries. All intervals use half-open `[startMs, endMs)` semantics so back-to-back shifts or
timeslots never double-match at their shared boundary.

## Volunteer Availability Model

### Five-layer timeline compilation
`AvailabilityTimeline` compiles each volunteer's availability into contiguous, non-overlapping
segments by layering five sources from lowest to highest precedence:

1. **Event boundary window**: `[event.startTime - startHours, event.endTime + endHours]` from
   `schedule-event-view-{start,end}-hours` — `available` inside, `unavailable` (`event-boundary`)
   outside.
2. **Daily preference window**: `availabilityTimingStart`–`availabilityTimingEnd` expanded per day
   in the event's timezone (handling overnight wrap-around such as `10:00`–`02:00` and DST
   transitions) — `unavailable` (`preference-window`) outside, with an optional 1-hour `avoid`
   buffer around window edges and before festival opening (`includePreferenceBuffer: true`).
3. **Requested program events** *(opt-in via `includeRequestedEvents: true`)*: downgrades
   `available` intervals overlapping selected `availabilityTimeslots` to `avoid`
   (`requested-event`) without upgrading `unavailable` intervals.
4. **Availability exceptions**: explicit `available`, `avoid`, and `unavailable` entries split
   layers 1–3 (`available` punches through event boundaries and daily windows; `unavailable` carves
   out temporary absences).
5. **Scheduled shifts** *(optional)*: active `schedule` assignments override all availability
   layers so an actively working volunteer is never reported as unavailable.

### Live operational status
In live roster views, segments map to three statuses: `shift` → `on-shift` (distinguished into
regular vs. backup), `available` or `avoid` → `available` (`avoid` is advisory, not an absence),
and `unavailable` → `unavailable` with `availableAgainAtMs` pointing to the next non-`unavailable`
segment (or `undefined` when none remains).
