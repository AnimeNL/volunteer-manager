# AnimeCon Volunteer Manager

The [AnimeCon](https://animecon.nl/) Volunteer Manager powers our volunteering teams—from a
volunteer's first application all the way through live shift schedules on the festival floor.

## Convention Management

A responsive, dark-mode-enabled administration area built to run multiple festivals in parallel,
backed by overview dashboards for event readiness, deadlines, finances, and system health.

### Event Management

Everything needed to plan and run an edition in one place:

- **Program & Scheduling**: Automatic program sync with AnimeCon's AnPlan tool (with change history
  and owner outreach), shift definitions, and cross-team scheduling aligned with the festival
  program.
- **Volunteers & Applications**: Dedicated workflows for incoming applications (including claiming),
  active volunteer rosters, retention tracking, and external vendors.
- **Logistics & Finances**: Hotel and training management (with versioned preference history,
  payment tracking, and non-volunteer guests), ticket refunds, and ticketing/financial dashboards
  covering volunteer, associate, and visitor tickets with QR codes, UTM filtering, and
  anonymisation.
- **Operations**: On-site Duty Book with AI-generated summaries, and a categorised Knowledge Base.

### Organisation Management

Cross-event tooling that keeps the wider organisation running smoothly:

- **Structure & Access**: Multi-tenant team and environment configuration paired with dynamic,
  role-based permissions supporting scoped grants and revokes.
- **Communications**: Multi-account threaded team e-mail inboxes (SMTP & IMAP) alongside
  AI-assisted, personalised volunteer outreach over e-mail, SMS, and WhatsApp.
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

## Volunteer Schedules

When the festival doors open, volunteers switch to a dedicated on-site schedule portal (with offline
support) complemented by live venue displays:

- Personal shift schedules, festival ticket QR codes, a searchable Knowledge Base, Duty Book access,
  and feedback tracking.
- Opt-in reminders for upcoming shifts and favourited events delivered over e-mail, SMS, or
  WhatsApp, with self-service opt-out.
- Physical venue displays showing live schedules with integrated help-request support so teams can
  respond quickly on the floor.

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
- **SMTP / IMAP**: Multi-account team e-mail delivery and threaded inboxes.
- **[Twilio](https://www.twilio.com/)**: SMS and WhatsApp messaging.
- **[Weeztix](https://weeztix.com/) & [YourTicketProvider](https://www.yourticketprovider.nl/)**:
  Ticketing and financial data.

## Contributing

Interested in running the Volunteer Manager locally, running the test suites, cutting a release, or
deploying to production? See [CONTRIBUTE.md](CONTRIBUTE.md).

This project is licensed under the [MIT License](LICENSE).
