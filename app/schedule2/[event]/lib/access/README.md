# Volunteer Access (`app/schedule2/[event]/lib/access`)

This component is the single deciding unit governing volunteer, team, and shift visibility in the
volunteer schedule portal (`schedule2`). Because portal routes load independently across React
Server Components and Server Actions rather than shipping one client payload, every entry point
consults one pure, unit-tested `VolunteerAccess` instance (projected from the permanent `@lib/event`
`EventState` cache and memoized per request via `React.cache`) so directory views, profiles,
schedules, search, and Server Actions enforce identical rules and direct URLs cannot bypass
filtering.

## Visibility Model

### Team visibility & isolation
A viewer's `visibleTeams` set is the union of enabled event teams where they hold (1) an accepted
registration (`memberTeams`, preserving multi-team memberships), (2) standing 1-hop directional
visibility from any team in `memberTeams` (configured in `/admin/organisation/structure/`), or (3)
team-scoped `volunteers.participation:read` or `volunteers.schedules:read` permissions. Unrelated
teams are isolated by default. When a volunteer belongs to both a visible team and a hidden team,
viewers see them only under the visible team and cannot see shifts owned by their hidden team
(unless shared or handing off); a volunteer with no hidden-team membership borrowed onto a
cross-team shift (e.g., a shared briefing) keeps that shift visible on their schedule. Self-access
always reveals the viewer's own profile, all own shifts regardless of owning team, favourites, and
avatar controls.

### Shared shifts & exact-touching handoffs
For each shift `s` assigned to the viewer, `SharedShiftIndex` matches any other accepted
volunteer's shift `t` when both share the same `shiftId` or the same non-null `activityId`
(internal shifts without an `activityId` match only by `shiftId`) and satisfy
`t.startMs <= s.endMs && s.startMs <= t.endMs`. Matches classify relative to `s` as `outgoing`
(`t.endMs === s.startMs && t.startMs < s.startMs`), `overlapping`
(`t.startMs < s.endMs && s.startMs < t.endMs`, including zero-duration overlaps), or `incoming`
(`t.startMs === s.endMs && t.endMs > s.endMs`).

### Volunteer visibility tiers
`VolunteerAccess.queryVolunteer(targetUserId)` resolves every target to a discriminated tier
(`requireVolunteer()` throws `404 Not Found` on `undefined` so participation cannot be
enumerated):

| Tier | Condition | Directory & search | Profile (`/volunteers/[id]`) | Visible shifts |
|---|---|---|---|---|
| `undefined` | No accepted visible team and no shared shift | Hidden | `404 Not Found` | None |
| `'shared-shift'` | Matched shared/handoff shift only | Hidden | Restricted (identity, team/role, leader phone) | Matched shared/handoff shifts only |
| `'full'` | Self or accepted in `visibleTeams` | Visible under visible team(s) | Full (schedule, availability, scoped notes, phone) | Visible-team, borrowed, and shared shifts |

### Field-level access
Visibility does not imply access to private fields. Phone numbers (and WhatsApp links) are exposed
for `isSelf`, when the viewer holds `volunteers.participation:read` on at least one of the target's
visible teams, or when the target holds a team-leader role (`rolePermissionGrant !== null`) in a
visible team (for `'full'`) or any accepted team (for `'shared-shift'`). Registration notes compute
`readableNoteTeamIds` and `editableNoteTeamIds` per visible team via
`volunteers.participation:{read,update}`. Avatar management requires `isSelf` or
`organisation.avatars`.

## Design Tradeoffs

### Directional, non-transitive team visibility
Storing directional edges (`team_id -> visible_team_id`) supports both symmetric partnerships
(Crew ↔ Crew Care) and asymmetric support teams (a support team seeing everyone without exposing
its internal roster) while keeping evaluation strictly 1-hop to prevent accidental transitive leaks
through hub teams.

### Zero-tolerance exact-touching handoffs
Matching `t.startMs <= s.endMs && s.startMs <= t.endMs` with zero tolerance handles back-to-back
transitions (e.g., `12:00`–`15:00` → `15:00`–`18:00`) symmetrically for outgoing and incoming
volunteers without leaking unrelated shifts separated by breaks; a tolerance constant can be added
in one place if schedules later introduce transition gaps.

### Capability object over per-route functional guards
Mirroring `AccessControl` in `app/lib/auth/access/`, exposing a synchronous `VolunteerAccess`
capability object (with `VolunteerAccess.fromEventState()`, `VolunteerAccess.empty()`, and an
internal `SharedShiftIndex`) keeps access policy decoupled from UI projection, trivial to unit-test
without database mocks, and type-safe via the `'shared-shift' | 'full'` discriminated union so
callers cannot accidentally read schedule or note fields on restricted profiles.
