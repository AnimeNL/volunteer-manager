# AnimeCon Volunteer Manager

The [AnimeCon](https://animecon.nl/) Volunteer Manager powers our volunteering teams—from a
volunteer's first application all the way through live shift schedules on the festival floor.

## Convention Management

A responsive, dark-mode-enabled administration area built to run multiple festivals in parallel,
backed by overview dashboards for event readiness, deadlines, finances, and system health.

### Event Management

Everything needed to plan and run an edition in one place:

- **Program & Scheduling**: Automatic program sync with AnimeCon's AnPlan tool (with change history
  and owner outreach), shift definitions, cross-team scheduling aligned with the festival program,
  and review workflows for open shift offer requests.
- **Volunteers & Applications**: Dedicated workflows for incoming applications (including claiming),
  active volunteer rosters, retention tracking, and external vendors.
- **Logistics & Finances**: Hotel and training management (with versioned preference history,
  payment tracking, and non-volunteer guests), ticket refunds, automated volunteer and associate
  ticket issuance, and ticketing/financial dashboards covering volunteer, associate, and visitor
  tickets with QR codes, UTM filtering, encrypted attendee names, and anonymisation.
- **Operations**: On-site Duty Book with AI-generated summaries, and a categorised Knowledge Base.

### Organisation Management

Cross-event tooling that keeps the wider organisation running smoothly:

- **Structure & Access**: Multi-tenant team and environment configuration paired with dynamic,
  role-based permissions supporting scoped grants and revokes.
- **Communications**: Multi-account outbound e-mail alongside AI-assisted, personalised
  volunteer outreach over e-mail, SMS, and WhatsApp.
- **Accountability & Privacy**: Structured audit logging, outbound message logs, API
  instrumentation, and a GDPR-compliant data export tool with strict time and request limits.
- **Venue Displays & Feedback**: Central management for physical venue screens, volunteer feedback,
  and direct integration with our friends at [Del a Rie Advies](https://delarieadvies.nl).

## Volunteer Registration

A multi-tenant landing page directs visitors to all active events and into a CMS-backed registration
portal where they can apply and manage their participation:

- Passwordless sign-in with passkeys or Argon2id passwords, complete with per-device session
  management.
- Self-service, versioned preferences for hotels, trainings, availability, language, and ticket
  refunds.

## On-Site Volunteer Portal

When the festival doors open, volunteers switch to a mobile-first, installable Progressive Web App
(PWA) with offline schedule fallback, instant client-side search, and live venue displays:

- **Personal Schedules & Self-Service**: Day-grouped shift timetables interleaved with favourited
  festival program events, shift handoff and relief visibility ("working with" / "after your shift"
  / no-relief flags), self-service shift offering and open shift claiming with overlap detection,
  iCal/ICS calendar subscriptions, and opt-in reminders over e-mail, SMS, or WhatsApp.
- **Festival Program & Interactive Map**: Live "what's on now" area views, searchable program
  activities with assigned volunteer coverage, and an interactive venue map with highlighted
  location and area polygons.
- **On-Site Operations & Triage**: Real-time help-request triage and acknowledgement from physical
  venue displays, team Duty Book incident logging with unread tracking and AI summaries, per-team
  announcements, pending shift offer alerts and muteable unseen-shift warnings for team leads,
  on-duty backup rosters, and live First Aid and Security vendor schedules.
- **Credentials, Logistics & Knowledge**: Digital festival ticket QR codes, confirmed hotel room
  and roommate assignments, a role- and team-scoped Knowledge Base, privacy-preserving team
  directories, and post-event feedback.

## Architecture

Built with Next.js, React, and TypeScript on top of a MySQL (or MariaDB) database accessed through
[ts-sql-query](https://ts-sql-query.readthedocs.io/en/stable/). A
[purpose-built scheduler](app/lib/scheduler/) runs one-off and recurring tasks outside of user
requests so interactive pages stay fast and responsive.

More detailed design notes live alongside the core subsystems:
[Authentication](app/lib/auth/README.md), [Database](app/lib/database/README.md),
[Events](app/lib/event/README.md), [Scheduler](app/lib/scheduler/README.md), and
[Subscriptions](app/lib/subscriptions/README.md).

## Integrations

- **[AnPlan](https://animecon.nl/)**: Automatic festival program synchronisation.
- **[Del a Rie Advies](https://delarieadvies.nl)**: On-site advice and guidance integration.
- **[Google Gemini](https://ai.google.dev/)**: AI-assisted outreach, Duty Book summaries, and
  content generation.
- **SMTP**: Multi-account team e-mail delivery.
- **[Twilio](https://www.twilio.com/)**: SMS and WhatsApp messaging.
- **[Weeztix](https://weeztix.com/) & [YourTicketProvider](https://www.yourticketprovider.nl/)**:
  Ticketing and financial data.

## Deployment

Production runs as a single-container Next.js standalone image built from [Dockerfile](Dockerfile)
(deployed on Coolify), with the task scheduler running in-process and MariaDB managed separately:

- **Build-time vs. runtime configuration**: All `APP_*` secrets (database credentials, token
  sealing keys, encryption keys) and `SOURCE_COMMIT` are strictly runtime-only and injected when
  the container starts. Only `GH_TOKEN` (optional, for the private timeline package),
  `NEXT_PUBLIC_MUI_LICENSE_KEY`, and `APP_ANALYTICS` are read during the image build.
- **BuildKit secrets**: The Dockerfile supports Docker BuildKit secrets (Coolify's *Use Build
  Secrets* option) so `GH_TOKEN` is mounted ephemerally during `npm ci` without entering image
  layers or cache keys. Local builds work out of the box without any secrets by falling back to the
  timeline proxy.
- **Health checks**: `healthcheck.mjs` verifies that `/statusz` returns HTTP 200 and renders the
  status page cleanly before traffic switches to a newly deployed container.

## Security

The Volunteer Manager handles personal, financial, and operational data across multiple teams and
events, and is built with defence in depth:

- **Authentication & Access Control**: Passkeys (WebAuthn, required for sensitive and PII-facing
  permissions) and Argon2id passwords, revocable per-device sessions, rate limiting, and
  deny-by-default permissions scoped to individual events and teams.
- **Data Protection**: Application-layer AES-256-GCM-SIV encryption at rest with domain-separated,
  rotatable keys for sensitive records and credentials, strictly parameterised queries, controlled
  data exports, and anonymisation for historical reporting.
- **Auditing & Hardening**: Structured audit logs for security- and privacy-relevant actions, a
  hardened non-root container runtime with runtime-only secrets, and strict HTTP security headers.

For full details on the security architecture and how to report a vulnerability privately, see
[SECURITY.md](SECURITY.md).

## Contributing

Interested in running the Volunteer Manager locally, running the test suites, cutting a release, or
deploying to production? See [CONTRIBUTE.md](CONTRIBUTE.md).

This project is licensed under the [MIT License](LICENSE).
