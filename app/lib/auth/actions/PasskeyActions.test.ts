// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const mockRecordErrorLog = vi.fn();
const mockRecordLog = vi.fn();

vi.mock('@lib/Environment', () => ({
    determineEnvironment: async () => ({
        id: 1,
        domain: 'animecon.team',
        title: 'Volunteering Crew',
    }),
}));

vi.mock('@lib/ErrorLog', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@lib/ErrorLog')>();
    return {
        ...actual,
        RecordErrorLog: (...args: any[]) => mockRecordErrorLog(...args),
    };
});

vi.mock('@lib/log/LogRecorder', () => ({
    RecordAfterRequestFinished: (...args: any[]) => mockRecordLog(...args),
    RecordImmediately: vi.fn(),
}));

import { createPasskeyChallengeAction, deletePasskeyAction, listPasskeysAction,
    registerPasskeyAction } from './PasskeyActions';
import { hashPassword } from '../Password';
import { mockCookieJar, resetAuthActionTestState, signInTestUser } from './ActionTestHelpers';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { kAuthRateLimits } from '../RateLimit';
import { kAuthType } from '@lib/database';
import { kLogSeverity } from '@lib/ErrorLog';

describe('PasskeyActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(async () => {
        mockRecordErrorLog.mockClear();
        mockRecordLog.mockClear();
        await resetAuthActionTestState('203.0.113.30');
    });

    it('lists registered passkeys formatted for the current RP ID', async () => {
        await signInTestUser(mockConnection, { userId: 42 });
        mockConnection.expect('selectManyRows', () => [
            {
                passkeyId: 9,
                name: 'MacBook Touch ID',
                credentialId: Buffer.from('cred-1'),
                credentialPublicKey: Buffer.from('pub-1'),
                counter: 3n,
                created: '2026-03-15 10:00:00',
                lastUsed: null,
            },
        ]);

        const result = await listPasskeysAction();
        expect(result).toEqual({
            success: true,
            passkeys: [
                {
                    id: 9,
                    label: 'MacBook Touch ID',
                    description: 'Created on 15/03/2026, never used',
                },
            ],
        });
    });

    it('creates a passkey registration challenge stored in a sealed HttpOnly cookie', async () => {
        const currentHash = await hashPassword('CurrentPassword1');
        await signInTestUser(mockConnection, { userId: 42 });
        mockConnection.expect('selectOneColumnOneRow', () => 42);
        mockConnection.expect('selectManyRows', () => [
            { authType: kAuthType.password, authValue: currentHash },
        ]);
        mockConnection.expect('selectManyRows', () => []);

        const result = await createPasskeyChallengeAction({ currentPassword: 'CurrentPassword1' });
        expect(result.success).toBe(true);
        expect(result.options?.optionsJSON.rp.id).toBe('animecon.team');
        expect(result.options?.optionsJSON.authenticatorSelection?.userVerification)
            .toBe('required');
        expect(mockCookieJar.get('passkey_challenge')?.value).toBeTruthy();
        expect(mockCookieJar.get('passkey_challenge')?.options.httpOnly).toBe(true);

        // Malformed registration payload with a valid challenge fails gracefully without throwing:
        await signInTestUser(mockConnection, { userId: 42 });
        const invalidRegistration = await registerPasskeyAction({
            name: 'YubiKey',
            registration: { id: 'cred-1', rawId: 'mismatch', type: 'public-key' } as any,
        });
        expect(invalidRegistration).toEqual({
            success: false,
            error: 'The passkey registration could not be verified',
        });
        expect(mockRecordErrorLog).toHaveBeenCalledWith(expect.objectContaining({
            severity: kLogSeverity.Warning,
        }));
    });

    it('rejects passkey registration when no challenge cookie is present', async () => {
        await signInTestUser(mockConnection, { userId: 42 });

        const result = await registerPasskeyAction({
            name: 'YubiKey',
            registration: { id: 'cred-1' } as any,
        });

        expect(result.success).toBe(false);
        expect(result.error).toContain('passkey registration flow');
    });

    it('deletes passkeys after current password verification and logs AccountPasskeyDelete',
        async () =>
    {
        const currentHash = await hashPassword('CurrentPassword1');
        await signInTestUser(mockConnection, { userId: 42 });
        mockConnection.expect('selectOneColumnOneRow', () => 42);
        mockConnection.expect('selectManyRows', () => [
            { authType: kAuthType.password, authValue: currentHash },
        ]);
        mockConnection.expect('delete', () => 1);

        const result = await deletePasskeyAction({ id: 9, currentPassword: 'CurrentPassword1' });
        expect(result).toEqual({ success: true });
        expect(mockRecordLog).toHaveBeenCalledWith(expect.objectContaining({
            type: 'AccountPasskeyDelete',
        }));
    });

    it('rejects passkey creation and deletion when current password is wrong or an access code',
        async () =>
    {
        const currentHash = await hashPassword('CurrentPassword1');

        // Wrong password for createPasskeyChallengeAction:
        await signInTestUser(mockConnection, { userId: 42 });
        mockConnection.expect('selectOneColumnOneRow', () => 42);
        mockConnection.expect('selectManyRows', () => [
            { authType: kAuthType.password, authValue: currentHash },
        ]);

        const wrongCreate = await createPasskeyChallengeAction({ currentPassword: 'WrongPassword1' });
        expect(wrongCreate).toEqual({ success: false, error: 'That is not your current password.' });
        expect(mockCookieJar.has('passkey_challenge')).toBe(false);

        // One-time access codes are excluded from the credential lookup (`allowAccessCode: false`):
        await signInTestUser(mockConnection, { userId: 42 });
        mockConnection.expect('selectOneColumnOneRow', () => 42);
        mockConnection.expect('selectManyRows', (_query: string, params: any[]) => {
            expect(params).toContain(kAuthType.password);
            expect(params).not.toContain(kAuthType.code);
            return [];
        });

        const codeDelete = await deletePasskeyAction({ id: 9, currentPassword: 'ABCD-EFGH' });
        expect(codeDelete).toEqual({ success: false, error: 'That is not your current password.' });
        expect(mockRecordLog).not.toHaveBeenCalled();

        // Repeated failed attempts trigger rate limiting before hitting the database:
        for (let i = 2; i < kAuthRateLimits.passwordChangeByUser.limit; ++i) {
            await signInTestUser(mockConnection, { userId: 42 });
            mockConnection.expect('selectOneColumnOneRow', () => 42);
            mockConnection.expect('selectManyRows', () => []);
            await deletePasskeyAction({ id: 9, currentPassword: 'WrongPassword1' });
        }

        await signInTestUser(mockConnection, { userId: 42 });
        const rateLimited = await deletePasskeyAction({ id: 9, currentPassword: 'CurrentPassword1' });
        expect(rateLimited.success).toBe(false);
        expect(rateLimited.error).toContain('Too many password verification attempts');
    });
});
