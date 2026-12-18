// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import crypto from 'node:crypto';

const kMinimumSecretLength = 32;
const kTokenLength = 24;

function getIcsTokenSecret(): string {
    const secret = process.env.APP_SEALED_TOKEN_KEYS_SESSION;
    if (!secret || secret.length < kMinimumSecretLength) {
        throw new Error(
            'Unable to sign ICS calendar token: APP_SEALED_TOKEN_KEYS_SESSION must be at least ' +
            `${kMinimumSecretLength} characters long.`);
    }

    return secret;
}

/**
 * Computes a deterministic, URL-safe HMAC token authorizing live ICS calendar subscription access
 * to `userId`'s schedule for `eventSlug`, bound to `users.session_token` so password resets,
 * deactivation, or anonymization immediately revoke existing subscription URLs.
 */
export function createCalendarSubscriptionToken(
    eventSlug: string, userId: number, sessionToken: number): string
{
    return crypto
        .createHmac('sha256', getIcsTokenSecret())
        .update(`schedule-ics:v2:${eventSlug}:${userId}:${sessionToken}`)
        .digest('base64url')
        .slice(0, kTokenLength);
}

/**
 * Verifies a calendar subscription `token` for `(eventSlug, userId, sessionToken)` in constant
 * time.
 */
export function verifyCalendarSubscriptionToken(
    eventSlug: string, userId: number, sessionToken: number, token: string): boolean
{
    if (token.length !== kTokenLength)
        return false;

    const expected = Buffer.from(
        createCalendarSubscriptionToken(eventSlug, userId, sessionToken), 'utf8');
    const actual = Buffer.from(token, 'utf8');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
