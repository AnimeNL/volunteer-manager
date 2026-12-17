// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import type { cookies } from 'next/headers';

import { buildCookieOptions } from './Constants';
import { requireSealingSecret, sealToken, unsealToken } from './SealedToken';

/**
 * Name of the short-lived cookie carrying a sealed WebAuthn challenge.
 */
const kPasskeyChallengeCookieName = 'passkey_challenge';

/**
 * Maximum lifetime of a WebAuthn challenge, in seconds (5 minutes).
 */
const kPasskeyChallengeTtlSeconds = 5 * 60;

/**
 * Maximum number of consumed challenge strings retained in memory for replay protection.
 */
const kMaxConsumedChallenges = 5_000;

declare namespace globalThis {
    let animeConConsumedPasskeyChallenges: Map<string, number> | undefined;
}

/**
 * Returns the shared in-process set of consumed WebAuthn challenges mapped to their expiry
 * timestamps in milliseconds.
 */
function getConsumedChallenges(): Map<string, number> {
    globalThis.animeConConsumedPasskeyChallenges ??= new Map();
    return globalThis.animeConConsumedPasskeyChallenges;
}

/**
 * Records `challenge` as consumed until its TTL expires. Returns `false` if the challenge has
 * already been consumed (replay attempt) and `true` otherwise.
 */
function markChallengeConsumed(challenge: string, now: number): boolean {
    const consumed = getConsumedChallenges();
    for (const [ key, expiresAt ] of consumed) {
        if (expiresAt <= now)
            consumed.delete(key);
    }

    const existingExpiry = consumed.get(challenge);
    if (existingExpiry !== undefined && existingExpiry > now)
        return false;

    consumed.set(challenge, now + kPasskeyChallengeTtlSeconds * 1000);
    while (consumed.size > kMaxConsumedChallenges) {
        const oldestKey = consumed.keys().next().value;
        if (oldestKey === undefined)
            break;

        consumed.delete(oldestKey);
    }

    return true;
}

/**
 * Clears all tracked consumed passkey challenges. Intended for use in unit tests.
 */
export function clearConsumedPasskeyChallenges(): void {
    getConsumedChallenges().clear();
}

/**
 * Secret used to seal passkey challenges. Cryptographically isolated from session cookies via
 * SealedToken's per-purpose HKDF key derivation and AAD.
 */
const kPasskeyChallengePassword = requireSealingSecret('APP_SEALED_TOKEN_KEYS_SESSION');

/**
 * Payload bound to a single WebAuthn ceremony in a sealed cookie.
 */
interface PasskeyChallengePayload {
    challenge: string;
    flow: 'authenticate' | 'register';
    rpId: string;
    userId: number;
}

type CookieStore = Awaited<ReturnType<typeof cookies>>;

/**
 * Seals a WebAuthn challenge into a short-lived `HttpOnly` cookie on `cookieStore`.
 */
export function writePasskeyChallengeCookie(
    cookieStore: CookieStore, payload: PasskeyChallengePayload): void
{
    const sealed = sealToken(
        payload, 'passkey-challenge', kPasskeyChallengePassword, kPasskeyChallengeTtlSeconds);

    cookieStore.set(
        kPasskeyChallengeCookieName, sealed, buildCookieOptions(kPasskeyChallengeTtlSeconds));
}

/**
 * Reads, clears (single-use), and validates a sealed WebAuthn challenge cookie against the
 * expected `flow`, `rpId`, and `userId`. Returns the expected challenge string, or `undefined` if
 * missing, expired, tampered, or bound to a different ceremony.
 */
export function consumePasskeyChallengeCookie(
    cookieStore: CookieStore,
    expected: Omit<PasskeyChallengePayload, 'challenge'>): string | undefined
{
    const cookie = cookieStore.get(kPasskeyChallengeCookieName);
    if (!cookie?.value)
        return undefined;

    cookieStore.set(kPasskeyChallengeCookieName, '', buildCookieOptions(0));

    try {
        const payload = unsealToken<PasskeyChallengePayload>(
            cookie.value, 'passkey-challenge', kPasskeyChallengePassword);

        if (payload.flow !== expected.flow ||
            payload.rpId !== expected.rpId ||
            payload.userId !== expected.userId ||
            typeof payload.challenge !== 'string' ||
            !payload.challenge.length)
        {
            return undefined;
        }

        if (!markChallengeConsumed(payload.challenge, Date.now()))
            return undefined;

        return payload.challenge;
    } catch {
        return undefined;
    }
}
