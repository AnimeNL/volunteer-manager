// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SetRecordErrorLogDeferDelegate } from '@lib/ErrorLog';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { useMockConnection } from '@lib/database/Connection';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

const mockInvalidateCache = vi.fn();
const mockLogRecord = vi.fn();
const mockRequireAuth = vi.fn();

vi.mock('next/headers', () => ({
    headers: async () => new Headers(),
}));

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        invalidateCache: (...args: unknown[]) => mockInvalidateCache(...args),
    };
});

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();
    const context = buildAuthenticationContext({
        user: {
            id: 42,
            firstName: 'Lead',
            lastName: 'Volunteer',
            name: 'Lead Volunteer',
            nameOrFirstName: 'Lead',
            username: 'lead@animecon.nl',
        },
    });

    return {
        ...actual,
        getAuthenticationContext: async () => context,
        requireVolunteerAuthenticationWithEventAndTeam: (...args: unknown[]) =>
            mockRequireAuth(...args),
    };
});

vi.mock('@lib/log', () => ({
    LogBuilder: {
        for: () => {
            const builder = {
                withCondition: () => builder,
                withInitiatorUser: () => builder,
                withAffectedUser: () => builder,
                record: (...args: unknown[]) => mockLogRecord(...args),
            };
            return builder;
        },
    },
}));

describe('VolunteerNotesActions', () => {
    const mockConnection = useMockConnection();

    beforeAll(() => {
        SetRecordErrorLogDeferDelegate(async () => {});
    });

    beforeEach(() => {
        mockInvalidateCache.mockReset();
        mockLogRecord.mockReset();
        mockRequireAuth.mockReset();
    });

    it('updates multiple teams, trims/clears blank notes, and invalidates cache once', async () => {
        const teamMap: Record<string, { id: number; title: string }> = {
            crew: { id: 1, title: 'Crew' },
            stewards: { id: 3, title: 'Stewards' },
        };

        mockRequireAuth.mockImplementation(async (_ctx, _event, teamSlug: string) => ({
            event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
            team: teamMap[teamSlug],
        }));

        const executedParams: unknown[][] = [];
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });

        const result = await updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: '  Has venue keys  ' },
                { team: 'stewards', notes: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(mockRequireAuth).toHaveBeenCalledTimes(2);
        expect(executedParams[0]).toContain('Has venue keys');
        expect(executedParams[1]).toContain(null);
        expect(mockInvalidateCache).toHaveBeenCalledTimes(1);
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.volunteer', { eventId: 7, userId: 20 });
        expect(mockLogRecord).toHaveBeenCalledTimes(2);
    });

    it('performs no database writes if any target team fails authorization', async () => {
        mockRequireAuth
            .mockResolvedValueOnce({
                event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
                team: { id: 1, title: 'Crew' },
            })
            .mockRejectedValueOnce(new Error('Forbidden'));

        const result = await updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: 'Allowed' },
                { team: 'stewards', notes: 'Denied' },
            ],
        });

        expect(result.success).toBe(false);
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
