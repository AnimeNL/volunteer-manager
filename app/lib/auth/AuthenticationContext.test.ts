// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { getAccessFallbackHTTPStatus, isHTTPAccessFallbackError }
    from 'next/dist/client/components/http-access-fallback/http-access-fallback';

import type { SessionData } from './Session';
import { AccessControl } from './access/AccessControl';
import { invalidateCache } from '@lib/cache';
import { buildAuthenticationContext, expectAuthenticationQuery } from './AuthenticationTestHelpers';
import { executeAccessCheck } from './access/PermissionCheck';
import { getAuthenticationContext, impersonateUser, requireAuthenticationContext }
    from './AuthenticationContext';
import { hashSessionSecret } from './SessionStore';
import { initialisePasskeyPermissions } from './access/PasskeyPermissions';
import { initialisePermissionRoles } from './access/PermissionRoles';
import { kSessionCookieName, sealSession, unsealSession } from './Session';
import { mockCookieJar } from '@lib/test/nextMocks';
import { useMockConnection } from '@lib/database/ConnectionMock';

function setSessionCookieValue(value: string): void {
    mockCookieJar.set(kSessionCookieName, { value, options: {} });
}

function getSessionCookieValue(): string | undefined {
    return mockCookieJar.get(kSessionCookieName)?.value;
}

async function expectHttpStatus(fn: () => unknown, status: 401 | 403): Promise<void> {
    try {
        await fn();
        expect.unreachable(`Expected HTTP ${status} error`);
    } catch (error: unknown) {
        expect(isHTTPAccessFallbackError(error)).toBe(true);
        expect(getAccessFallbackHTTPStatus(error as any)).toBe(status);
    }
}

describe('AuthenticationContext', () => {
    const mockConnection = useMockConnection();

    beforeEach(async () => {
        await initialisePermissionRoles([]);
        await initialisePasskeyPermissions([]);
    });

    it('authenticates and caches server-backed per-device sessions across multiple devices',
        async () =>
    {
        const setSessionCookie = async (session: SessionData) => {
            setSessionCookieValue(sealSession(session));
        };

        const deviceA: SessionData = { sessionId: 101, userId: 42, secret: 'secret-a' };
        const deviceB: SessionData = { sessionId: 102, userId: 42, secret: 'secret-b' };

        // Device A misses cache: verifies session row, loads user, touches last_seen:
        await setSessionCookie(deviceA);
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 101,
            userId: 42,
            sessionTokenHash: hashSessionSecret('secret-a'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, { userId: 42, firstName: 'Alice' });
        mockConnection.expect('update', () => 1);

        const firstA = await getAuthenticationContext();
        expect(firstA.user?.firstName).toBe('Alice');

        // Repeat request from Device A hits cache with zero DB queries:
        const secondA = await getAuthenticationContext();
        expect(secondA.user?.firstName).toBe('Alice');

        // bypassCache forces a fresh database verification and reload:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 101,
            userId: 42,
            sessionTokenHash: hashSessionSecret('secret-a'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, { userId: 42, firstName: 'Alice Updated' });
        mockConnection.expect('update', () => 1);

        const bypassed = await requireAuthenticationContext(undefined, { bypassCache: true });
        expect(bypassed.user.firstName).toBe('Alice Updated');

        // Device B verifies once and merges into the user's cached session map without evicting A:
        await setSessionCookie(deviceB);
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 102,
            userId: 42,
            sessionTokenHash: hashSessionSecret('secret-b'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, { userId: 42, firstName: 'Alice' });
        mockConnection.expect('update', () => 1);

        const firstB = await getAuthenticationContext();
        expect(firstB.user?.firstName).toBe('Alice');

        // Both Device A and Device B now hit cache with zero DB queries:
        await setSessionCookie(deviceA);
        expect((await getAuthenticationContext()).user?.firstName).toBe('Alice');
        await setSessionCookie(deviceB);
        expect((await getAuthenticationContext()).user?.firstName).toBe('Alice');

        // Wrong secret does not hit cache and fails DB verification:
        await setSessionCookie({ sessionId: 101, userId: 42, secret: 'wrong-secret' });
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 101,
            userId: 42,
            sessionTokenHash: hashSessionSecret('secret-a'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expect((await getAuthenticationContext()).user).toBeUndefined();

        // Targeted invalidation forces Device A to re-verify against the database:
        await setSessionCookie(deviceA);
        invalidateCache('user.auth', { userId: 42 });
        mockConnection.expect('selectOneRow', () => undefined);
        expect((await getAuthenticationContext()).user).toBeUndefined();

        // Global clear evicts all cached entries:
        await setSessionCookie(deviceB);
        invalidateCache('role');
        mockConnection.expect('selectOneRow', () => undefined);
        expect((await getAuthenticationContext()).user).toBeUndefined();
    });

    it('preserves multiple teams per event in the authentication context', async () => {
        setSessionCookieValue(sealSession({
            sessionId: 401, userId: 88, secret: 'multi-team-secret',
        }));

        mockConnection.expect('selectOneRow', () => ({
            sessionId: 401,
            userId: 88,
            sessionTokenHash: hashSessionSecret('multi-team-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, {
            userId: 88,
            firstName: 'Multi',
            events: [
                { event: '2026', team: 'stewards', grant: 'event.duty-book:read' },
                { event: '2026', team: 'hosts' },
                { event: '2025', team: 'stewards' },
            ],
        });
        mockConnection.expect('update', () => 1);

        const context = await requireAuthenticationContext();
        expect(context.events.size).toBe(2);
        expect([ ...context.events.get('2026')! ]).toEqual([ 'stewards', 'hosts' ]);
        expect([ ...context.events.get('2025')! ]).toEqual([ 'stewards' ]);
        expect(context.access.can('event.duty-book', 'read', {
            event: '2026',
            team: 'stewards',
        })).toBe(true);
        expect(context.access.can('event.duty-book', 'read', {
            event: '2026',
            team: 'hosts',
        })).toBe(false);
    });

    it('executes permission checks and enforces requireAuthenticationContext()', async () => {
        // Unauthenticated visitors receive 401; authenticated users without permission receive 403:
        await expectHttpStatus(
            () => executeAccessCheck({ access: new AccessControl({}), user: undefined }, 'test.boolean'),
            401);
        await expectHttpStatus(
            () => executeAccessCheck(buildAuthenticationContext(), 'test.boolean'),
            403);

        executeAccessCheck(
            buildAuthenticationContext({ access: { grants: 'test.boolean' } }), 'test.boolean');

        // Scoped and CRUD permission checks:
        const scoped = buildAuthenticationContext({
            access: { grants: [ { permission: 'event.settings', event: '2026' } ] },
        });
        executeAccessCheck(scoped, { permission: 'event.settings', scope: { event: '2026' } });
        await expectHttpStatus(
            () => executeAccessCheck(
                scoped, { permission: 'event.settings', scope: { event: '2024' } }),
            403);

        const crud = buildAuthenticationContext({
            access: {
                grants: [
                    { permission: 'volunteers.participation:read', event: '2026', team: 'stewards' },
                ],
            },
        });
        executeAccessCheck(crud, {
            permission: 'volunteers.participation',
            operation: 'read',
            scope: { event: '2026', team: 'stewards' },
        });
        await expectHttpStatus(
            () => executeAccessCheck(crud, {
                permission: 'volunteers.participation',
                operation: 'update',
                scope: { event: '2026', team: 'stewards' },
            }),
            403);

        // requireAuthenticationContext() throws 401 for visitors, 403 for missing permission:
        await expectHttpStatus(() => requireAuthenticationContext(), 401);

        setSessionCookieValue(sealSession({
            sessionId: 201, userId: 7, secret: 'req-secret',
        }));
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 201,
            userId: 7,
            sessionTokenHash: hashSessionSecret('req-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, {
            userId: 7,
            firstName: 'Bob',
            accessControl: { grants: 'test.boolean' },
        });
        mockConnection.expect('update', () => 1);

        const ctx = await requireAuthenticationContext('test.boolean');
        expect(ctx.user.firstName).toBe('Bob');
        await expectHttpStatus(() => requireAuthenticationContext('root'), 403);

        // When `bypassCache` fails verification, the stale cache entry is evicted:
        mockConnection.expect('selectOneRow', () => undefined);
        await expectHttpStatus(
            () => requireAuthenticationContext(undefined, { bypassCache: true }), 401);

        mockConnection.expect('selectOneRow', () => undefined);
        expect((await getAuthenticationContext()).user).toBeUndefined();
    });

    it('impersonates active accounts and rejects missing or inactive accounts', async () => {
        // Without a verified prior session, impersonation is rejected with zero DB queries:
        const unauthenticated = await impersonateUser(999, {
            impersonatorUserId: 1,
            returnUrl: '/admin/organisation/accounts/999',
        });
        expect(unauthenticated).toBeUndefined();
        expect(mockCookieJar.has(kSessionCookieName)).toBe(false);

        // Missing or inactive target returns undefined without revoking or writing a cookie:
        const adminCookie = sealSession({
            sessionId: 300, userId: 1, secret: 'admin-secret',
        });
        setSessionCookieValue(adminCookie);
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 300,
            userId: 1,
            sessionTokenHash: hashSessionSecret('admin-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        mockConnection.expect('selectOneRow', () => undefined);
        const missing = await impersonateUser(999, {
            impersonatorUserId: 1,
            returnUrl: '/admin/organisation/accounts/999',
        });
        expect(missing).toBeUndefined();
        expect(getSessionCookieValue()).toBe(adminCookie);

        // Mismatched impersonatorUserId is rejected:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 300,
            userId: 1,
            sessionTokenHash: hashSessionSecret('admin-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        const mismatched = await impersonateUser(55, {
            impersonatorUserId: 99,
            returnUrl: '/admin/organisation/accounts/55',
        });
        expect(mismatched).toBeUndefined();

        // Failed atomic revocation of the prior session aborts without creating a new session:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 300,
            userId: 1,
            sessionTokenHash: hashSessionSecret('admin-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, { userId: 55, firstName: 'Target' });
        mockConnection.expect('delete', () => 0);
        const failedRevoke = await impersonateUser(55, {
            impersonatorUserId: 1,
            returnUrl: '/admin/organisation/accounts/55',
        });
        expect(failedRevoke).toBeUndefined();
        expect(getSessionCookieValue()).toBe(adminCookie);

        // Active target revokes the admin's prior session and writes an impersonation cookie:
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 300,
            userId: 1,
            sessionTokenHash: hashSessionSecret('admin-secret'),
            passkeyAuthenticated: true,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, { userId: 55, firstName: 'Target' });
        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 300, 1 ]);
            return 1;
        });

        let impersonationParams: any[] = [];
        mockConnection.expect('insertReturningLastInsertedId', (_query, params) => {
            impersonationParams = params;
            return 303;
        });

        const impersonated = await impersonateUser(55, {
            impersonatorUserId: 1,
            returnUrl: '/admin/organisation/accounts/55',
            ip: '203.0.113.5',
        });
        expect(impersonated?.id).toBe(55);
        expect(impersonated?.firstName).toBe('Target');
        expect(impersonationParams[2]).toBe(false);
        expect(impersonationParams[5]).toBe(true);

        const sealedCookie = getSessionCookieValue();
        expect(sealedCookie).toBeDefined();
        const session = unsealSession(sealedCookie!);
        expect(session.sessionId).toBe(303);
        expect(session.userId).toBe(55);

        // Self-impersonation is rejected with zero DB queries and preserves the existing cookie:
        const selfAttempt = await impersonateUser(1, {
            impersonatorUserId: 1,
            returnUrl: '/admin',
        });
        expect(selfAttempt).toBeUndefined();
        expect(getSessionCookieValue()).toBe(sealedCookie);

        // Nested impersonation is rejected without revoking or overwriting the existing cookie:
        const nestedCookie = sealSession({
            sessionId: 301, userId: 2, secret: 'imp-secret',
        });
        setSessionCookieValue(nestedCookie);
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 301,
            userId: 2,
            sessionTokenHash: hashSessionSecret('imp-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: 1,
            impersonatorReturnUrl: '/admin',
            impersonatorPasskeyAuthenticated: false,
        }));

        const nestedAttempt = await impersonateUser(55, {
            impersonatorUserId: 2,
            returnUrl: '/admin',
        });
        expect(nestedAttempt).toBeUndefined();
        expect(getSessionCookieValue()).toBe(nestedCookie);
    });

    it('isolates cached passkey and standard contexts across concurrent sessions', async () => {
        await initialisePasskeyPermissions([ 'test.boolean' ]);

        const passkeyDevice: SessionData = { sessionId: 501, userId: 77, secret: 'pk-secret' };
        const standardDevice: SessionData = { sessionId: 502, userId: 77, secret: 'pw-secret' };

        // Passkey session misses cache and loads passkey-enabled context:
        setSessionCookieValue(sealSession(passkeyDevice));
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 501,
            userId: 77,
            sessionTokenHash: hashSessionSecret('pk-secret'),
            passkeyAuthenticated: true,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, {
            userId: 77,
            firstName: 'Dana',
            accessControl: { grants: 'test.boolean' },
        });
        mockConnection.expect('update', () => 1);

        const passkeyCtx = await requireAuthenticationContext();
        expect(passkeyCtx.access.can('test.boolean')).toBe(true);
        expect(passkeyCtx.access.getOmittedPasskeyPermissions()).toEqual([]);

        // Concurrent password session for the same user must not inherit passkey permissions:
        setSessionCookieValue(sealSession(standardDevice));
        mockConnection.expect('selectOneRow', () => ({
            sessionId: 502,
            userId: 77,
            sessionTokenHash: hashSessionSecret('pw-secret'),
            passkeyAuthenticated: false,
            impersonatorUserId: null,
            impersonatorReturnUrl: null,
            impersonatorPasskeyAuthenticated: false,
        }));
        expectAuthenticationQuery(mockConnection, {
            userId: 77,
            firstName: 'Dana',
            accessControl: { grants: 'test.boolean' },
        });
        mockConnection.expect('update', () => 1);

        const standardCtx = await requireAuthenticationContext();
        expect(standardCtx.access.can('test.boolean')).toBe(false);
        expect(standardCtx.access.getOmittedPasskeyPermissions()).toEqual([ 'test.boolean' ]);

        // Both devices hit cache with zero DB queries while preserving their own boundaries:
        setSessionCookieValue(sealSession(passkeyDevice));
        expect((await requireAuthenticationContext()).access.can('test.boolean')).toBe(true);
        setSessionCookieValue(sealSession(standardDevice));
        expect((await requireAuthenticationContext()).access.can('test.boolean')).toBe(false);
    });
});
