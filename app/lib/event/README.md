# Event State (`app/lib/event`)

This component maintains a permanent, permission-neutral, time-independent operational model of
each event: its public and internal program, participating teams and roles, active volunteers and
their availability preferences, shift definitions, and scheduled shift assignments. Live schedule
views, rosters, and shift lookups read from this shared model synchronously without repeating
database queries across requests or duplicating cached state per viewer or clock offset.

## Caching & Freshness

### Domain-partitioned caching
Each event's operational state is held permanently in server memory and partitioned into five
independent slices matching natural write boundaries: festival program (areas, locations,
activities, and timeslots), teams and roles (including standing team-visibility rules, per-team
announcements, and portal publication windows), volunteers (participations, profiles, and
availability preferences), shifts (definitions and categories), and the shift schedule.
Dependencies flow in one direction — from program and teams into volunteers, shifts, and scheduled
assignments, and from there into derived views such as each volunteer's compiled availability
timeline and the schedule-facing program (`scheduleProgram`) — so updates propagate consistently
without rebuilding unaffected data.

### Lazy, targeted invalidation
Administrative and scheduling mutations notify the central cache invalidation layer, which marks
only the affected slice — or a single volunteer's record, or event-wide viewing-window settings —
as stale without immediately querying the database. On the next read, only stale slices are
reloaded, concurrent requests share a single in-flight refresh to prevent database spikes, and only
affected downstream indexes are rebuilt. Broad changes to an event's identity (such as dates or
timezone) evict the cached event outright.

### Point-in-time queries & boundary precision
Static event topology is separated from time-bound evaluation so a single cached snapshot serves
any requested instant, including simulated or offset clocks, for both current status and lateral
lookups (such as who relieves a volunteer next). All time intervals are treated as half-open
(inclusive of start, exclusive of end), guaranteeing that back-to-back shifts or program timeslots
never overlap or double-match at their shared boundary.

## Volunteer Availability Model

### Layered precedence
Each volunteer's availability is compiled into a continuous, non-overlapping timeline by applying
five layers from lowest to highest precedence:

1. **Event viewing window**: The configured margin before event start and after event end defines
   the baseline — available inside the window, unavailable outside it.
2. **Daily preference window**: The volunteer's stated start and end hours are expanded per day in
   the event's local timezone (handling overnight spans such as 10:00–02:00 and daylight-saving
   transitions), marking time outside the window unavailable. Registration previews may optionally
   add a one-hour "prefer to avoid" buffer around window edges and before festival opening.
3. **Requested program events** *(opt-in)*: When enabled for scheduling and registration previews,
   program timeslots the volunteer asked to attend downgrade available time to "prefer to avoid"
   without overriding existing unavailability.
4. **Explicit exceptions**: Individual available, "prefer to avoid", and unavailable overrides split
   the lower layers — an available exception punches through event boundaries and daily windows,
   while an unavailable exception carves out temporary absences.
5. **Scheduled shifts** *(live views)*: Active shift assignments override all availability layers
   so an actively working volunteer is never reported as unavailable.

### Live operational status
In live operational views such as the volunteer roster, each volunteer's current segment maps to
one of three statuses: **on shift** (distinguishing regular and backup assignments), **available**
(including "prefer to avoid" periods, which are advisory for coordinators rather than absences), or
**unavailable** — accompanied by the next time they are expected to become available, if any.
