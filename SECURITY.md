# Security

This document explains how to report security issues and provides a high-level overview of the
controls protecting the AnimeCon Volunteer Manager.

## Reporting a Vulnerability

Please do not open public GitHub issues for security vulnerabilities. Instead, report issues
privately using
[GitHub Security Advisories](https://github.com/AnimeNL/volunteer-manager/security/advisories/new)
or by e-mailing [security@animecon.nl](mailto:security@animecon.nl).

* **What to include:** A clear description of the issue, reproduction steps, and potential impact.
* **Response:** Reports are acknowledged within a few days and coordinated before any public
  disclosure.
* **Supported versions:** Fixes are applied to `main` and deployed to production. Older releases
  and third-party forks are not separately supported.

## Security Overview

### Accounts & Access Control

* **Passwords & recovery:** Passwords use OWASP-aligned Argon2id hashing with per-password random
  salts and constant-time verification, silently upgrading legacy hashes on sign-in.
  Administrator-issued one-time access codes expire after 24 hours, are Argon2id-hashed, are
  consumed on use, and only allow setting a new password rather than opening a session directly.
* **Passkeys (WebAuthn):** Passkey sign-in requires explicit user verification, binds short-lived
  encrypted challenges to the ceremony and account to prevent cross-flow replay, and monitors
  signature counters to help detect cloned authenticators. Sensitive permissions, especially those
  granting access to PII, require a passkey-authenticated session.
* **Sessions & tokens:** Per-device sessions store only SHA-256 hashes of 256-bit secrets in
  `HttpOnly`, `Secure`, `SameSite=Lax` cookies. This prevents session forgery from a database read
  leak and allows immediate per-device or bulk revocation on sign-out, password change,
  deactivation, or anonymization. Stateless cookies and e-mail links (registration, password resets,
  passkey challenges) use purpose-isolated AES-256-GCM encryption with single-use enforcement, and
  live ICS calendar subscription tokens bind to `users.session_token` for immediate revocation.
* **Scoped permissions:** Authorization is deny-by-default and scoped to individual events and
  teams, where same-level revocations override grants. High-risk account mutations bypass cached
  identity state to enforce live verification.
* **Abuse protection:** In-process sliding-window rate limits (keyed by IP and account) protect
  identity confirmation, sign-in, registration, password resets, password changes, and avatar
  uploads. Password reset flows are non-enumerable, redirects validate against strict relative
  paths, and administrator impersonation is audited and non-nestable.
* **Server Actions & webhooks:** Server Actions run through a centralized wrapper that enforces
  authentication by default (requiring explicit opt-in for visitor actions), validates inputs with
  Zod schemas, and logs failures centrally. Third-party webhooks (such as Twilio SMS and WhatsApp
  callbacks) are cryptographically verified using provider request signatures, enforce body size
  limits, and rate-limit unauthenticated audit writes.

For implementation details, threat-model tradeoffs, and architectural comparisons, see
[Authentication & Authorization](app/lib/auth/README.md).

### Data Protection

* **Column-level encryption at rest:** Sensitive personal, financial, operational, and integration
  records (such as banking details, dietary notes, incident reports, hotel and training records,
  outbound e-mails, ticket holder details, and external credentials or API keys) are encrypted in
  the application using authenticated AES-256-GCM-SIV before reaching the database, protecting
  them against raw database read leaks and backup exposure.
* **Key isolation & rotation:** Encryption keys are separated across nine functional domains
  (secrets, refunds, volunteers, duty book, hotels, trainings, outbox, ticketing, and programme
  data) and derived via HKDF-SHA256 from runtime-only environment secrets. Ciphertexts are bound to
  the target table, column, and key version to prevent cross-column substitution, and versioned
  key rings support zero-downtime rotation.
* **Uncached & masked secrets:** Integration tokens, API keys, and service credentials live in a
  dedicated encrypted table and are read on demand rather than held in in-memory caches. Admin
  forms mask stored credentials with a sentinel placeholder so plaintext secrets are not sent back
  to the browser.
* **Controlled data exports:** Shared exports (such as volunteer rosters and refund records) are
  protected by unguessable slugs, an explicit enable/disable toggle, expiration dates, maximum view
  limits, and per-access IP and user logging.
* **Safe queries & anonymization:** Database queries are built against schema-generated definitions
  with parameterized bindings and explicit transactional boundaries to prevent SQL injection.
  Encrypted personal columns support compact anonymization markers so historical financial and
  operational records can be retained after personal identifiers are removed.

For more on database connectivity, transactions, and schema management, see
[Database](app/lib/database/README.md).

### Content & Upload Safety

* **Safe rich-text rendering:** Markdown is compiled server-side directly into React components
  without raw HTML pass-through, and links are restricted to safe URI schemes to prevent stored
  XSS.
* **Hardened image uploads:** Uploaded images (such as avatars and Duty Book photos) enforce size
  limits and file signature validation, are stored under unguessable 12-character hashes instead of
  sequential IDs, and are served with `X-Content-Type-Options: nosniff` and
  `Content-Security-Policy: default-src 'none'; sandbox`.

### Auditing & Observability

* **Structured audit logs:** Security- and privacy-relevant mutations record the initiator, affected
  user, source IP address, user agent, and structured before/after diffs.
* **Operational trails:** Dedicated logs capture data export accesses, third-party integration and
  webhook calls, and runtime or authorization failures.

### Deployment & Transport Security

* **Container & proxy hardening:** Production runs as a non-root container user (`node`) from a
  minimal standalone Next.js build, installs dependencies from a frozen lockfile with lifecycle
  scripts disabled (`--ignore-scripts`), and injects build-time secrets ephemerally via Docker
  BuildKit secrets so they are never persisted in image layers. A trusted reverse proxy validates
  `Host` and overwrites `X-Forwarded-For`.
* **HTTP security headers:** Responses include the following security headers:

| Header | Configuration |
| :--- | :--- |
| `Content-Security-Policy` / `Content-Security-Policy-Report-Only` | Per-request nonces, `'strict-dynamic'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-src 'none'`, `frame-ancestors 'none'`, reporting to `/api/csp-report` (report-only by default; enforceable via `APP_CSP_REPORT_ONLY=0`). |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `Permissions-Policy` | `camera=(self), microphone=(), geolocation=(), payment=(), usb=()` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (production only) |
