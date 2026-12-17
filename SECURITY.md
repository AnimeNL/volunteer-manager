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
  replay, and monitors signature counters to help detect cloned authenticators.
* **Revocable sessions & purpose-isolated tokens:** Per-device sessions are stored server-side as
  SHA-256 hashes of 256-bit secrets in `HttpOnly`, `Secure`, `SameSite=Lax` cookies — preventing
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
