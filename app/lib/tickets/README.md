# Ticketing Abstraction (`app/lib/tickets`)

This component provides a provider-agnostic ticketing layer (`TicketService`) over external ticketing partners (currently Weeztix and YourTicketProvider), together with shared formatting and configuration helpers.

## Design Properties

### Capability-driven interface
Different ticketing partners support different subsets of order management, confirmation e-mails, barcode scanning, and volunteer ticket automation. Each backend exposes a structured `TicketServiceCapabilities` object so admin routes and Server Actions gate UI controls and mutations on declared capabilities rather than branching on provider names.

### Provider-neutral domain contracts
Public types (`Purchase`, `Ticket`, `TicketConfiguration`, `TicketFinancialSummary`, `VolunteerTicket`, and `FinancialFilter`) present a uniform model across providers. Third-party SDK payloads and API quirks stay encapsulated inside each provider backend.

### Consistent lookup semantics
`createTicketService()` resolves an event’s configured ticketing partner and returns `undefined` when ticketing is not configured or incomplete, rather than throwing. Individual purchase and ticket lookups similarly return `undefined` when a record is absent, reserving exceptions for unrecoverable transport or configuration errors.

### Built-in PII anonymisation
Each backend implements `anonymizeTickets()` to strip personally identifiable information from non-complimentary visitor ticket records once an event’s retention window expires, keeping data minimisation consistent regardless of provider.

## Tradeoffs

Maintaining a shared `TicketService` interface requires translating new provider-specific features through a common contract. In exchange, historical events using older providers and current events using newer providers share the same admin dashboards, financial processors, and volunteer ticket workflows without duplicating route or UI logic.
