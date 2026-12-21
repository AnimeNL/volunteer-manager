// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { RateLimitPolicy } from '@lib/RateLimit';

/**
 * Whether authentication cookies should carry the `Secure` attribute. Enabled in production where
 * traffic is served over HTTPS, while still allowing local HTTP development.
 */
const kSecureCookie = process.env.NODE_ENV === 'production';

/**
 * Number of seconds after which an authentication session expires (270 days, covering an annual
 * festival preparation cycle while ensuring volunteers sign in again between editions).
 */
export const kSessionExpirationTimeSeconds = 270 * 24 * 60 * 60;

/**
 * Number of seconds after which an administrator impersonation session expires (24 hours),
 * limiting both the impersonation session and automatic impersonator passkey restoration.
 */
export const kImpersonationExpirationTimeSeconds = 24 * 60 * 60;

/**
 * Predefined rate limit policies for authentication flows. Per-IP limits are sized to accommodate
 * multiple volunteers sharing convention Wi-Fi NAT while blocking automated abuse.
 */
export const kAuthRateLimits = {
    avatarUploadByUser: { limit: 20, windowSeconds: 60 * 60 },
    confirmIdentityByIp: { limit: 300, windowSeconds: 15 * 60 },
    passwordChangeByUser: { limit: 10, windowSeconds: 15 * 60 },
    passwordResetByAccount: { limit: 5, windowSeconds: 60 * 60 },
    passwordResetByIp: { limit: 15, windowSeconds: 60 * 60 },
    registerByIp: { limit: 10, windowSeconds: 60 * 60 },
    signInByAccount: { limit: 10, windowSeconds: 15 * 60 },
    signInByIp: { limit: 300, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimitPolicy>;

/**
 * Builds standard `HttpOnly`, `SameSite=Lax` cookie attributes for authentication cookies.
 */
export function buildCookieOptions(maxAge: number) {
    return {
        httpOnly: true,
        maxAge,
        path: '/',
        sameSite: 'lax' as const,
        secure: kSecureCookie,
    };
}
