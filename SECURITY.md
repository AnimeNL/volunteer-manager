# Security Overview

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
  with key-rotation support and single-use enforcement.
* **Rate limiting & abuse protection:** Sliding-window rate limits (keyed by IP and account)
  protect sign-in, registration, password resets, and profile updates, alongside non-enumerable
  password reset flows, strict relative-path redirect validation, and audited, non-nestable
  administrator impersonation.
* **Deny-by-default, scoped authorization:** Permissions follow a hierarchical, deny-by-default
  model scoped to individual events and teams, where same-level revocations override grants and
  high-risk account mutations bypass cached identity state to enforce live verification.

For full implementation details, threat-model tradeoffs, and architectural comparisons, see
[Authentication & Authorization](app/lib/auth/README.md).

## Data Storage

* **Column-level encryption at rest:** Particularly sensitive records (including volunteer refund
  banking details, third-party integration credentials, AI API keys, SMTP passwords, visitor ticket
  holder names, and external activity owner contacts) are encrypted at the application layer with
  authenticated AES-256-GCM-SIV before being written to the database, protecting them against raw
  database read leaks and backups exposure.
* **Domain-separated keys & rotation:** Encryption keys are isolated by functional domain (secrets,
  refunds, ticketing, and programme data), derived via HKDF-SHA256 from runtime-only environment
  secrets, and cryptographically bound to the target table, column, and key version to prevent
  cross-column ciphertext substitution. Versioned key rings allow zero-downtime key rotation.
* **Uncached secret storage:** Integration tokens, API keys, and service credentials are stored in
  a dedicated encrypted table and read directly from the database on demand rather than retained in
  in-memory application caches.
* **Parameterized, type-safe queries:** All database queries are built against schema-generated
  definitions using strictly parameterized bindings, preventing SQL injection while enforcing
  explicit, scoped transactional boundaries.
* **Anonymization without data loss:** Encrypted personal columns support compact anonymization
  markers, allowing historical records (such as ticket sales and refund logs) to be retained for
  financial and operational reporting once personal identifiers are removed.

For more on database connectivity, transactions, and schema management, see
[Database](app/lib/database/README.md).
