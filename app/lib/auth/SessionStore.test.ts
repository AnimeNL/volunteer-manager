// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Cache } from '@lib/cache';
import { createAndWriteUserSessionCookie, createUserSession, hashSessionSecret,
    revokeAllUserSessions, revokeAndClearCurrentSessionCookie, revokeUserSession,
    verifyUserSession } from './SessionStore';
import { kSessionCookieName, sealSession, unsealSession } from './Session';
import { useMockConnection } from '@lib/database/ConnectionMock';

describe('SessionStore', () => {
    const mockConnection = useMockConnection();

    it('creates a session storing only the SHA-256 hash of the random secret', async () => {
        let insertedParams: any[] = [];

        mockConnection.expect('insertReturningLastInsertedId', (_query: string, params: any[]) => {
            insertedParams = params;
            return 77;
        });

        const created = await createUserSession({
            userId: 42,
            impersonatorReturnUrl: 'https://evil.example.com',
            ip: '203.0.113.5',
            userAgent: 'TestAgent/1.0',
        });

        expect(created.sessionId).toBe(77);
        expect(created.userId).toBe(42);
        expect(created.secret.length).toBeGreaterThanOrEqual(40);
        expect(insertedParams).toContain(hashSessionSecret(created.secret));
        expect(insertedParams).not.toContain(created.secret);
        expect(insertedParams).not.toContain('https://evil.example.com');
    });

    it('verifies matching secrets and rejects mismatched or missing sessions', async () => {
        const secret = 'valid-random-session-secret-value';
        const storedHash = hashSessionSecret(secret);

        mockConnection.expect('selectOneRow', () => ({
            sessionId: 77,
            userId: 42,
            sessionTokenHash: storedHash,
            passkeyAuthenticated: true,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin/organisation/accounts/42',
            impersonatorPasskeyAuthenticated: false,
        }));

        await expect(verifyUserSession(77, secret)).resolves.toEqual({
            sessionId: 77,
            userId: 42,
            passkeyAuthenticated: true,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin/organisation/accounts/42',
            impersonatorPasskeyAuthenticated: false,
        });

        // Wrong secret fails constant-time comparison:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 77,
            userId: 42,
            sessionTokenHash: storedHash,
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));

        await expect(verifyUserSession(77, 'wrong-secret')).resolves.toBeUndefined();

        // Missing or expired row returns undefined:
        mockConnection.expect('selectOneRow', () => undefined);
        await expect(verifyUserSession(999, secret)).resolves.toBeUndefined();
    });

    it('revokes individual sessions, user sessions, and initiated impersonation sessions',
        async () =>
    {
        const authCache = Cache.getInstance('Authentication');
        authCache.set(42, { sessions: new Map() });
        authCache.set(99, { sessions: new Map() });

        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 77, 42 ]);
            return 1;
        });
        await expect(revokeUserSession(77, 42)).resolves.toBe(true);
        expect(authCache.has(42)).toBe(false);

        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 77, 42 ]);
            return 0;
        });
        await expect(revokeUserSession(77, 42)).resolves.toBe(false);

        authCache.set(42, { sessions: new Map() });
        mockConnection.expect('selectOneColumnManyRows', () => [ 99 ]);
        mockConnection.expect('delete', (query, params) => {
            expect(query).toContain('impersonator_user_id');
            expect(params).toEqual([ 42, 42, 77 ]);
            return 3;
        });

        await revokeAllUserSessions(42, 77);
        expect(authCache.has(42)).toBe(false);
        expect(authCache.has(99)).toBe(false);
    });

    it('writes persistent session cookies and restores impersonator sessions on sign-out',
        async () =>
    {
        const jar = new Map<string, { value: string; options: any }>();
        const cookieStore = {
            get: (name: string) => {
                const entry = jar.get(name);
                return entry ? { name, value: entry.value } : undefined;
            },
            set: (name: string, value: string, options: any) => {
                jar.set(name, { value, options });
            },
        } as any;

        // Create an impersonation session cookie:
        mockConnection.expect('insertReturningLastInsertedId', () => 88);
        const impersonation = await createAndWriteUserSessionCookie(cookieStore, {
            userId: 42,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin/organisation/accounts/42',
        });

        expect(jar.get(kSessionCookieName)?.options.httpOnly).toBe(true);
        expect(jar.get(kSessionCookieName)?.options.sameSite).toBe('lax');
        expect(jar.get(kSessionCookieName)?.options.maxAge).toBe(24 * 60 * 60);

        // Signing out revokes the impersonation session and restores the impersonator:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 88,
            userId: 42,
            sessionTokenHash: hashSessionSecret(impersonation.secret),
            passkeyAuthenticated: false,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin/organisation/accounts/42',
            impersonatorPasskeyAuthenticated: false,
        }));
        mockConnection.expect('delete', () => 1);
        mockConnection.expect('selectOneColumnOneRow', () => 1);
        mockConnection.expect('insertReturningLastInsertedId', () => 89);

        const restored = await revokeAndClearCurrentSessionCookie(cookieStore);
        expect(restored).toEqual({
            restoredImpersonator: true,
            returnUrl: '/admin/organisation/accounts/42',
        });

        const restoredCookie = unsealSession(jar.get(kSessionCookieName)!.value);
        expect(restoredCookie).toMatchObject({ sessionId: 89, userId: 1 });
        expect(jar.get(kSessionCookieName)?.options.maxAge).toBe(270 * 24 * 60 * 60);

        // Signing out again (non-impersonated) clears the cookie completely:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 89,
            userId: 1,
            sessionTokenHash: hashSessionSecret((restoredCookie as any).secret),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        mockConnection.expect('delete', () => 1);

        const signedOut = await revokeAndClearCurrentSessionCookie(cookieStore);
        expect(signedOut).toEqual({ restoredImpersonator: false });
        expect(jar.get(kSessionCookieName)?.value).toBe('');
        expect(jar.get(kSessionCookieName)?.options.maxAge).toBe(0);

        // Pre-existing unsafe impersonatorReturnUrl in DB is sanitized to undefined on restore:
        mockConnection.expect('insertReturningLastInsertedId', () => 90);
        const unsafeSession = await createAndWriteUserSessionCookie(cookieStore, {
            userId: 42,
            impersonatorUserId: 1,
        });
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 90,
            userId: 42,
            sessionTokenHash: hashSessionSecret(unsafeSession.secret),
            passkeyAuthenticated: false,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '//evil.example.com/phish',
            impersonatorPasskeyAuthenticated: false,
        }));
        mockConnection.expect('delete', () => 1);
        mockConnection.expect('selectOneColumnOneRow', () => 1);
        mockConnection.expect('insertReturningLastInsertedId', () => 91);

        await expect(revokeAndClearCurrentSessionCookie(cookieStore)).resolves.toEqual({
            restoredImpersonator: true,
            returnUrl: undefined,
        });
    });

    it('prevents duplicate impersonation restores and ignores unverified cookies on sign-out',
        async () =>
    {
        const authCache = Cache.getInstance('Authentication');
        authCache.clear();

        const jar = new Map<string, { value: string; options: any }>();
        const cookieStore = {
            get: (name: string) => {
                const entry = jar.get(name);
                return entry ? { name, value: entry.value } : undefined;
            },
            set: (name: string, value: string, options: any) => {
                jar.set(name, { value, options });
            },
        } as any;

        const secret = 'concurrent-sign-out-secret';
        jar.set(kSessionCookieName, {
            value: sealSession({ sessionId: 95, userId: 42, secret }),
            options: {},
        });

        // Concurrent sign-out where the DB row was already deleted must not restore impersonator:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 95,
            userId: 42,
            sessionTokenHash: hashSessionSecret(secret),
            passkeyAuthenticated: false,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin/organisation/accounts/42',
            impersonatorPasskeyAuthenticated: false,
        }));
        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 95, 42 ]);
            return 0;
        });

        await expect(revokeAndClearCurrentSessionCookie(cookieStore)).resolves.toEqual({
            restoredImpersonator: false,
        });
        expect(jar.get(kSessionCookieName)?.value).toBe('');
        expect(jar.get(kSessionCookieName)?.options.maxAge).toBe(0);

        // Expired or revoked session clears the cookie without deleting or evicting auth cache:
        authCache.set(42, { sessions: new Map() });
        jar.set(kSessionCookieName, {
            value: sealSession({ sessionId: 96, userId: 42, secret }),
            options: {},
        });

        mockConnection.expect('selectOneRow', () => undefined);
        await expect(revokeAndClearCurrentSessionCookie(cookieStore)).resolves.toEqual({
            restoredImpersonator: false,
        });
        expect(jar.get(kSessionCookieName)?.value).toBe('');
        expect(jar.get(kSessionCookieName)?.options.maxAge).toBe(0);
        expect(authCache.has(42)).toBe(true);

        authCache.clear();
    });

    it('revokes any pre-existing session cookie by default when writing a new session',
        async () =>
    {
        const jar = new Map<string, { value: string; options: any }>();
        const cookieStore = {
            get: (name: string) => {
                const entry = jar.get(name);
                return entry ? { name, value: entry.value } : undefined;
            },
            set: (name: string, value: string, options: any) => {
                jar.set(name, { value, options });
            },
        } as any;

        jar.set(kSessionCookieName, {
            value: sealSession({ sessionId: 70, userId: 11, secret: 'old-secret' }),
            options: {},
        });

        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 70, 11 ]);
            return 1;
        });
        mockConnection.expect('insertReturningLastInsertedId', () => 71);

        const replaced = await createAndWriteUserSessionCookie(cookieStore, { userId: 42 });
        expect(replaced.sessionId).toBe(71);
        expect(unsealSession(jar.get(kSessionCookieName)!.value))
            .toMatchObject({ sessionId: 71, userId: 42 });

        // Passing `{ revokeExisting: false }` skips deleting the existing session row:
        mockConnection.expect('insertReturningLastInsertedId', () => 72);

        const kept = await createAndWriteUserSessionCookie(
            cookieStore, { userId: 42 }, { revokeExisting: false });
        expect(kept.sessionId).toBe(72);
        expect(unsealSession(jar.get(kSessionCookieName)!.value))
            .toMatchObject({ sessionId: 72, userId: 42 });
    });

    it('persists passkey authentication state and preserves it across impersonation restore',
        async () =>
    {
        let defaultParams: any[] = [];
        mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
            defaultParams = params;
            return 201;
        });
        await createUserSession({ userId: 42 });
        expect(defaultParams[2]).toBe(false);
        expect(defaultParams[5]).toBe(false);

        let passkeyParams: any[] = [];
        mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
            passkeyParams = params;
            return 202;
        });
        await createUserSession({
            userId: 42,
            passkeyAuthenticated: true,
            impersonatorPasskeyAuthenticated: true,
        });
        expect(passkeyParams[2]).toBe(true);
        expect(passkeyParams[5]).toBe(true);

        const jar = new Map<string, { value: string; options: any }>();
        const cookieStore = {
            get: (name: string) => {
                const entry = jar.get(name);
                return entry ? { name, value: entry.value } : undefined;
            },
            set: (name: string, value: string, options: any) => {
                jar.set(name, { value, options });
            },
        } as any;

        const secret = 'restore-passkey-secret';
        for (const impersonatorPasskey of [ true, false ]) {
            jar.set(kSessionCookieName, {
                value: sealSession({ sessionId: 203, userId: 42, secret }),
                options: {},
            });

            mockConnection.expect('selectOneRow', () => ({
                sessionId: 203,
                userId: 42,
                sessionTokenHash: hashSessionSecret(secret),
                passkeyAuthenticated: false,
                impersonatorUserId: 1,
                impersonatorReturnUrl: '/admin',
                impersonatorPasskeyAuthenticated: impersonatorPasskey,
            }));
            mockConnection.expect('delete', () => 1);
            mockConnection.expect('selectOneColumnOneRow', () => 1);

            let restoredParams: any[] = [];
            mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
                restoredParams = params;
                return 204;
            });

            const result = await revokeAndClearCurrentSessionCookie(cookieStore);
            expect(result.restoredImpersonator).toBe(true);
            expect(restoredParams[2]).toBe(impersonatorPasskey);
        }
    });

    it('caps impersonation session DB expiration to 24h and skips restore once expired',
        async () =>
    {
        let standardParams: any[] = [];
        mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
            standardParams = params;
            return 301;
        });
        await createUserSession({ userId: 42 });

        let impersonationParams: any[] = [];
        mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
            impersonationParams = params;
            return 302;
        });
        await createUserSession({ userId: 42, impersonatorUserId: 1 });

        const standardExpires = (standardParams[6] as Temporal.Instant).epochMilliseconds;
        const impersonationExpires =
            (impersonationParams[6] as Temporal.Instant).epochMilliseconds;
        const deltaHours = (standardExpires - impersonationExpires) / (60 * 60 * 1000);
        expect(deltaHours).toBeGreaterThan(268 * 24);

        const jar = new Map<string, { value: string; options: any }>();
        const cookieStore = {
            get: (name: string) => {
                const entry = jar.get(name);
                return entry ? { name, value: entry.value } : undefined;
            },
            set: (name: string, value: string, options: any) => {
                jar.set(name, { value, options });
            },
        } as any;

        const secret = 'expired-impersonation-secret';
        jar.set(kSessionCookieName, {
            value: sealSession({ sessionId: 302, userId: 42, secret }, 24 * 60 * 60),
            options: {},
        });

        // Expired session in DB (`selectOneRow` returns undefined):
        mockConnection.expect('selectOneRow', () => undefined);

        const result = await revokeAndClearCurrentSessionCookie(cookieStore);
        expect(result).toEqual({ restoredImpersonator: false });
        expect(jar.get(kSessionCookieName)?.value).toBe('');
    });
});
