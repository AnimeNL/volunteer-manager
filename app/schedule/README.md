# Volunteer Schedule Portal (`app/schedule`)

The Volunteer Schedule Portal is the mobile-first web application volunteers use during an event to
view their shifts, browse the festival program, coordinate Duty Book incidents and help requests,
claim or offer shifts, and receive upcoming shift reminders.

## Dry Run Mode

Dry run mode allows organisers and developers to rehearse an upcoming event ahead of time by
running the portal and background schedule reminders at a shared, simulated point in time without
notifying uninvolved volunteers.

### Global Clock & Per-User Overrides

Dry run mode is controlled globally from **Admin → System → Settings** (*Schedule: Dry run*) via an
explicit enable switch and a clock offset in seconds. When enabled:

* **Clock precedence**: Individual developers with event settings access can still set a personal
  simulated time on `/schedule/[event]/settings` to jump ahead or behind the group. The portal
  resolves time in order: **per-user override → global dry-run offset → wall clock**.
* **Visual cue**: Whenever either a global dry-run offset or a personal override is active, the
  portal header displays a read-only simulated clock pill, and `/schedule/[event]/settings` shows a
  warning banner with the global dry-run time.
* **Intentionally narrow scope**: Portal availability windows remain strictly evaluated against
  wall-clock time, and last-seen schedule timestamps are not recorded while any time offset is
  active so dry-run visits never pollute real event state.

### Participation & Notification Safety

Outgoing schedule-related notifications are gated at the task layer so a dry run can safely execute
against real event data without contacting volunteers who are not part of the rehearsal:

* **Per-user opt-in**: Developers opt their own account in or out via the *Participate in dry run*
  checkbox on `/schedule/[event]/settings`.
* **Task-level bail-out**: While dry run mode is enabled, e-mail, SMS, and WhatsApp delivery tasks
  originating from schedule subscriptions (help requests, Duty Book incidents, shift offers) and
  schedule reminders check whether the target user is participating. Tasks for non-participating
  accounts bail out cleanly with an informative log entry before contacting SMTP or Twilio, while
  still succeeding so the scheduler does not retry them.
* **Non-schedule messages stay unaffected**: Account registration, volunteer application,
  authentication (e.g. password reset), and manual administrative e-mails are not restricted by
  schedule dry-run mode.

### Reminders & Post-Dry-Run Cleanup

While dry run mode is enabled, the reminder sweeper evaluates active events and lead windows at the
global dry-run clock and restricts lookups to opted-in dry-run participants. Participants still go
through normal deduplication so they receive each reminder once rather than on every sweep.

When a dry run concludes, disable **Dry run mode** in **Admin → System → Settings** and use the
**Reset dry-run participants** utility on the same page. This clears all per-user dry-run opt-ins
and removes any future reminder deduplication rows recorded for those participants so their real
event reminders fire normally when the festival begins.
