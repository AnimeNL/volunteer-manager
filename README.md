# AnimeCon Volunteer Manager

The [AnimeCon](https://animecon.nl/) Volunteer Manager powers our volunteering teams, from a
volunteer’s first application all the way through live shift schedules on the festival floor.

## Convention Management

A responsive, dark-mode-enabled administration area built to run multiple festivals in parallel,
backed by overview dashboards for event readiness, deadlines, finances, and system health.

### Event Management

Everything needed to plan and run an edition in one place:

- **Programme & Scheduling**: Automatic programme sync with AnimeCon’s AnPlan tool, shift
  scheduling across teams, schedule change alerts, open shift offers, and direct shift swaps.
- **Volunteers & Applications**: Dedicated workflows for incoming applications (including claiming),
  active volunteer rosters, retention tracking, and external vendors.
- **Logistics & Finances**: Hotel and training management with versioned preferences and payment
  tracking, ticket refunds, and automated volunteer and associate ticket issuance.
- **Ticketing Dashboards**: Real-time visibility across volunteer, associate, and visitor tickets,
  including QR codes and financial reporting.
- **Operations**: On-site Duty Book and a categorised Knowledge Base.

### Organisation Management

Cross-event tooling that keeps the wider organisation running smoothly:

- **Structure & Access**: Multi-tenant team and environment configuration paired with dynamic,
  role-based permissions supporting scoped grants and revokes.
- **Communications**: Multi-account outbound email alongside AI-assisted, personalised volunteer
  outreach over email, SMS, and WhatsApp.
- **Accountability & Privacy**: Outbound message logs, API instrumentation, and a GDPR-compliant
  data export tool with strict time and request limits.
- **Venue Displays & Feedback**: Central management for physical venue screens, volunteer feedback,
  and direct integration with our friends at [Del a Rie Advies](https://delarieadvies.nl).

## Volunteer Registration

A multi-tenant landing page directs visitors to all active events and into a CMS-backed registration
portal where they can apply and manage their participation:

- **Account & Sign-In**: Passwordless sign-in with passkeys or passwords, complete with per-device
  session management.
- **Self-Service Preferences**: Versioned preferences for hotels, trainings, availability, language,
  and ticket refunds.

## On-Site Volunteer Portal

When the festival doors open, volunteers switch to a mobile-first, installable Progressive Web App
(PWA) with offline schedule fallback, instant client-side search, and live venue displays:

- **Personal Schedules & Self-Service**: Daily timetables combining your shifts and favourited
  events, shift handovers, shift offering, direct teammate swaps, open shift claiming, backup
  cover, calendar subscriptions, and reminders over email, SMS, or WhatsApp.
- **Festival Programme & Interactive Map**: Browse the programme by day, time of day, or what’s
  on right now (including all-day spaces), explore by area, see volunteer coverage, and find
  rooms on an interactive venue map.
- **On-Site Operations & Triage**: Venue help-request triage, shift-offer approvals for team
  leads, team Duty Book incident logs with AI summaries, announcements, shift alerts, backup
  rosters, ticket-holder lists, and vendor schedules.
- **Credentials, Logistics & Knowledge**: Digital ticket QR codes, confirmed hotel room details,
  an event-scoped Knowledge Base, privacy-friendly team directories, and post-event feedback.

New to the portal? Read the [Volunteer Schedule Portal Guide](app/schedule/README.md).

## Architecture

Built with Next.js, React, and TypeScript on top of a MySQL (or MariaDB) database accessed through
[ts-sql-query](https://ts-sql-query.readthedocs.io/en/stable/). A purpose-built scheduler runs
one-off and recurring tasks outside of user requests so interactive pages stay fast and responsive.

More detailed design notes live alongside the core subsystems:
[Audit Logging](app/lib/log/README.md), [Authentication](app/lib/auth/README.md),
[Cache](app/lib/cache/README.md), [Database](app/lib/database/README.md),
[Events](app/lib/event/README.md), [Scheduler](app/lib/scheduler/README.md),
[Subscriptions](app/lib/subscriptions/README.md), and [Ticketing](app/lib/tickets/README.md).

## Integrations

- **[AnPlan](https://animecon.nl/)**: Automatic festival programme synchronisation.
- **[Del a Rie Advies](https://delarieadvies.nl)**: On-site advice and guidance integration.
- **[Google Gemini](https://ai.google.dev/)**: AI-assisted outreach, Duty Book summaries, and
  content generation.
- **SMTP**: Multi-account team email delivery.
- **[Twilio](https://www.twilio.com/)**: SMS and WhatsApp messaging.
- **[Weeztix](https://weeztix.com/) & [YourTicketProvider](https://www.yourticketprovider.nl/)**:
  Ticketing and financial data.

## Deployment

Production runs as a single-container Next.js standalone image built from [Dockerfile](Dockerfile)
(deployed on Coolify), with the task scheduler running in-process and MariaDB managed separately.
Application secrets are injected strictly at runtime, and the Docker `HEALTHCHECK` probes
`/statusz` via `curl` before traffic switches to a newly deployed container. See [CONTRIBUTE.md](CONTRIBUTE.md#deployment) for build-time vs.
runtime configuration and BuildKit secret details.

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
  hardened non-root container runtime, and strict HTTP security headers.

For full details on the security architecture and how to report a vulnerability privately, see
[SECURITY.md](SECURITY.md).

## Contributing

Interested in running the Volunteer Manager locally, running the test suites, cutting a release, or
deploying to production? See [CONTRIBUTE.md](CONTRIBUTE.md).

This project is licensed under the [MIT License](LICENSE).
