# Reporting a Vulnerability

Please do not open public GitHub issues for security vulnerabilities. Instead, report issues
privately using [GitHub Security Advisories](https://github.com/AnimeNL/volunteer-manager/security/advisories/new)
or by e-mailing [peter@animecon.nl](mailto:peter@animecon.nl).

Include a clear description of the issue, reproduction steps, and potential impact. Reports are
acknowledged within a few days and coordinated before any public disclosure. Security fixes are
applied to the `main` branch and deployed to production; older releases and third-party forks are
not separately supported.

# Security Architecture

This document provides a high-level overview of the security measures implemented in the AnimeCon
Volunteer Manager. Each section summarises the key controls in place and links to detailed
technical documentation.

## Authentication & Authorization

* **Modern password & recovery hygiene:** Passwords are stored using OWASP-aligned Argon2id hashing
  with per-password random salts and constant-time verification, with legacy hashes silently
  upgraded on sign-in. Administrator-issued one-time access codes expire after 24 hours, are
  Argon2id-hashed, are consumed on use, and only permit setting a new password rather than opening
  a session directly.
* **Passkeys (WebAuthn):** Passkey authentication enforces explicit user verification, binds
  short-lived encrypted challenges to the specific ceremony and account to prevent cross-flow
  replay, and monitors signature counters to help detect cloned authenticators. Sensitive
  permissions, especially those that may grant access to PII, require a passkey-authenticated
  session and are omitted otherwise.
* **Revocable sessions & purpose-isolated tokens:** Per-device sessions are stored server-side as
  SHA-256 hashes of 256-bit secrets in `HttpOnly`, `Secure`, `SameSite=Lax` cookies, preventing
  session forgery from a database read leak and enabling immediate per-device or bulk revocation on
  sign-out, password change, deactivation, or anonymization. Stateless cookies and e-mail links
  (registration, password resets, passkey challenges) use purpose-isolated AES-256-GCM encryption
  with single-use enforcement.
* **Rate limiting & abuse protection:** In-process sliding-window rate limits (keyed by IP and
  account) protect identity confirmation, sign-in, registration, password resets, password changes,
  and avatar uploads, alongside non-enumerable password reset flows, strict relative-path redirect
  validation, and audited, non-nestable administrator impersonation.
* **Deny-by-default, scoped authorization:** Permissions follow a hierarchical, deny-by-default
  model scoped to individual events and teams, where same-level revocations override grants and
  high-risk account mutations bypass cached identity state to enforce live verification.
* **Server Action guards:** Server Actions execute through a centralized wrapper that enforces
  authentication by default (requiring explicit opt-in for visitor actions), validates all inputs
  against Zod schemas, and records validation and runtime failures centrally.
* **Inbound webhook verification:** Third-party webhooks (such as Twilio SMS and WhatsApp
  callbacks) are cryptographically authenticated using provider request signatures before processing
  and recorded in dedicated webhook audit logs.

For full implementation details, threat-model tradeoffs, and architectural comparisons, see
[Authentication & Authorization](app/lib/auth/README.md).

## Data Storage

* **Column-level encryption at rest:** Particularly sensitive records (including volunteer refund
  banking details, dietary requirements, internal volunteer and suspension notes, duty book incident
  reports, hotel booking details, external training participant details, outbound email bodies and
  headers, third-party integration credentials, AI API keys, SMTP passwords, visitor ticket
  holder details, and external activity owner contacts) are encrypted at the application layer with
  authenticated AES-256-GCM-SIV before being written to the database, protecting them against raw
  database read leaks and backups exposure.
* **Domain-separated keys & rotation:** Encryption keys are isolated across nine functional domains
  (secrets, refunds, volunteers, duty book, hotels, trainings, outbox, ticketing, and programme
  data), derived via HKDF-SHA256 from runtime-only environment secrets, and cryptographically
  bound to the target table, column, and key version to prevent cross-column ciphertext
  substitution. Versioned key rings allow zero-downtime key rotation.
* **Uncached & masked secret storage:** Integration tokens, API keys, and service credentials are
  stored in a dedicated encrypted table and read directly from the database on demand rather than
  retained in in-memory application caches. In administration forms, stored credentials are masked
  with a sentinel placeholder so plaintext secrets are not exposed back to the browser.
* **Controlled data exports:** Shared data exports (such as volunteer rosters and refund records)
  are gated by unguessable slugs, an explicit enable/disable toggle, expiration dates, maximum view
  limits, and per-access IP and user logging.
* **Safe rich-text rendering & file uploads:** Markdown content is compiled server-side directly
  into React components without raw HTML pass-through, and links are restricted to safe URI schemes
  to prevent stored XSS. Uploaded images (such as avatars and Duty Book photos) enforce size
  limits and file signature validation, are stored under unguessable 12-character hashes rather than
  sequential IDs, and are served with `X-Content-Type-Options: nosniff` and a static
  `Content-Security-Policy: default-src 'none'; sandbox` header.
* **Parameterized, type-safe queries:** All database queries are built against schema-generated
  definitions using strictly parameterized bindings, preventing SQL injection while enforcing
  explicit, scoped transactional boundaries.
* **Anonymization without data loss:** Encrypted personal columns support compact anonymization
  markers, allowing historical records (such as ticket sales and refund logs) to be retained for
  financial and operational reporting once personal identifiers are removed.

For more on database connectivity, transactions, and schema management, see
[Database](app/lib/database/README.md).

## Auditing & Observability

* **Structured audit logs:** Security- and privacy-relevant mutations record the initiator, affected
  user, source IP address, user agent, and structured before/after diffs in an audit log.
* **Operational & error trails:** Dedicated logs capture data export accesses, third-party
  integration and webhook calls, and runtime or authorization failures.

## Deployment & Transport Security

* **Runtime & container hardening:** Production runs as a non-root container user (`node`) from a
  minimal standalone Next.js build, installs dependencies from a frozen lockfile with lifecycle
  scripts disabled (`--ignore-scripts`), and injects build-time secrets ephemerally via Docker
  BuildKit secrets so they are never persisted in image layers. Production relies on a trusted
  reverse proxy to validate `Host` and overwrite `X-Forwarded-For`.
* **HTTP security headers:** Responses include the following headers:
  * `Content-Security-Policy` (or `Content-Security-Policy-Report-Only`) with per-request
    nonces, `'strict-dynamic'`, `object-src 'none'`, `frame-ancestors 'none'`, and violation
    reporting
  * `Cross-Origin-Opener-Policy: same-origin`
  * `Cross-Origin-Resource-Policy: same-origin`
  * `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
  * `X-Content-Type-Options: nosniff`
  * `X-Frame-Options: DENY` (`SAMEORIGIN` for `/images/logo.svg`)
  * `Referrer-Policy: strict-origin-when-cross-origin`
  * `Strict-Transport-Security: max-age=31536000; includeSubDomains` (in production)
  * `Content-Security-Policy-Report-Only`: Strict per-request nonce-based policy (`'strict-dynamic'`,
    `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`) with
    violation reporting to `/api/csp-report`, currently running in report-only mode prior to
    enforcement (enforceable via `APP_CSP_REPORT_ONLY=0`).
