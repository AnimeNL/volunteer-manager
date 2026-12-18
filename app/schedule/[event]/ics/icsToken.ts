// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import crypto from 'node:crypto';

import { requireSealingSecret } from '@lib/auth/SealedToken';

const kIcsTokenSecret = requireSealingSecret('APP_SEALED_TOKEN_KEYS_SESSION');
const kTokenLength = 24;

/**
 * Computes a deterministic, URL-safe HMAC token authorizing live ICS calendar subscription access
 * to `userId`'s schedule for `eventSlug`, bound to `users.session_token` so password resets,
 * deactivation, or anonymization immediately revoke existing subscription URLs.
 */
export function createCalendarSubscriptionToken(
    eventSlug: string, userId: number, sessionToken: number): string
{
    return crypto
        .createHmac('sha256', kIcsTokenSecret)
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
