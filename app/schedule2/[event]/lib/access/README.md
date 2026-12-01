# Volunteer Access (`app/schedule2/[event]/lib/access`)

This component is the single authoritative access-control boundary governing which teams,
volunteers, shifts, and personal details a signed-in user may view or edit in the volunteer
schedule portal. Because portal pages and actions load independently rather than shipping one
monolithic client payload, every entry point evaluates the same per-request policy against shared
event state so directories, profiles, schedules, search, and direct URLs enforce identical rules
and never leak hidden participation.

## Visibility Policy

### Team visibility & default isolation
Volunteers are isolated to their own teams by default. A viewer can see an enabled event team only
when they hold an accepted registration in that team, when one of their own teams has been granted
standing visibility into it, or when they hold team-scoped participation or scheduling read
permissions for that team. Standing visibility is directional and strictly one-hop: allowing Team A
to see Team B does not expose Team A to Team B, nor does it transitively expose teams visible to
Team B.

### Self-access & multi-team isolation
A volunteer can always see their own profile, all of their own shifts regardless of owning team,
their own favourites, and their own avatar controls. When another volunteer participates in both a
team visible to the viewer and a hidden team, the viewer sees them only under the visible team and
cannot see shifts owned by their hidden team (unless shared or handing off). When a volunteer with
no hidden-team membership is borrowed onto a cross-team shift such as a shared briefing, that shift
remains visible on their schedule.

### Shared shifts & shift handoffs
Volunteers scheduled on the same shift, or on different shifts attached to the same program
activity, can see one another whenever their assignments overlap or meet back-to-back (for example,
an outgoing shift ending at 15:00 and an incoming shift starting at 15:00). Internal shifts not
linked to a program activity match only within the same shift. Matched shifts are classified as
outgoing handoffs, overlapping shifts, or incoming handoffs.

### Volunteer visibility tiers & non-enumeration
Every volunteer resolves to one of three access tiers for a given viewer:

* **None**: Hidden from directories, search, and shift lists; direct profile URLs return "not
  found" so event participation cannot be enumerated.
* **Shared shift**: Visible only through a matched shared or handoff shift. Hidden from directories
  and search; direct profile links show a restricted view limited to identity, team/role, leader
  contact details (if applicable), and the matched shifts — omitting their full schedule,
  availability status, and notes.
* **Full**: Granted for oneself and for volunteers accepted in at least one visible team. Visible
  in directories and search under visible teams, with access to their full profile, schedule,
  availability, and visible-team, borrowed, and shared shifts.

### Private fields & administrative edits
Seeing a volunteer does not grant access to private details. Phone numbers and WhatsApp links are
shown only for oneself, to staff with participation read permission for at least one of the
volunteer's visible teams, or for team leaders — whose contact details are intentionally open to
anyone who can see them, including collaborating teams and shared shifts. Registration notes are
readable and editable strictly per visible team based on team-scoped participation permissions.
Managing another volunteer's avatar requires the dedicated avatar-management permission.

### Duty Book & Knowledge Base access
A team's Duty Book is accessible when Duty Book is enabled for that team and the viewer is either
an accepted member of the team or holds `event.duty-book` read permission for it (which also grants
access to hidden incidents). Knowledge Base categories with role or team restrictions are visible
when at least one of the viewer's enabled-team participations matches both restrictions, or when the
viewer holds `event.knowledge` for the event.

## Design Tradeoffs

### Directional, non-transitive team visibility
One-way visibility rules support both mutual partnerships (such as Crew and Crew Care) and
asymmetric support teams (seeing all rosters without exposing their own internal roster) while
preventing unintended transitive exposure through hub teams.

### Exact-touching handoffs without a grace window
Matching overlapping or zero-gap back-to-back shifts handles shift transitions symmetrically for
both outgoing and incoming volunteers without exposing unrelated shifts separated by breaks. If
schedules later rely on transition gaps, a single tolerance window can be introduced centrally.

### Centralized policy evaluation over per-route checks
Evaluating all visibility rules once per request in a dedicated policy layer — mirroring the
system's core permission engine — keeps access policy decoupled from page rendering, prevents
policy drift between directories and direct URLs, and ensures restricted profiles cannot
accidentally expose schedule or note fields.
