// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { SetRecordErrorLogDeferDelegate } from '@lib/ErrorLog';
import { VolunteerAccess } from '../lib/access/VolunteerAccess';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

const mockGetEventState = vi.fn();
const mockGetVolunteerAccess = vi.fn();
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
        requireVolunteerAuthenticationWithEvent: (...args: unknown[]) =>
            mockRequireAuth(...args),
    };
});

vi.mock('@lib/event', () => ({
    getEventState: (...args: unknown[]) => mockGetEventState(...args),
}));

vi.mock('../lib/access', () => ({
    getVolunteerAccess: (...args: unknown[]) => mockGetVolunteerAccess(...args),
}));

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

    const kTeams = [
        { id: 1, slug: 'crew', title: 'Crew' },
        { id: 3, slug: 'stewards', title: 'Stewards' },
    ];

    function setupAccess(editableTeamSlugs: string[]) {
        const access = new AccessControl({
            grants: editableTeamSlugs.map(team => ({
                permission: 'volunteers.participation',
                operation: 'update',
                event: '2026',
                team,
            })),
        });

        mockRequireAuth.mockResolvedValue({
            access,
            event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
            user: { id: 42 },
        });

        mockGetEventState.mockResolvedValue({
            volunteers: {
                getTeam: (slug: string) => kTeams.find(team => team.slug === slug),
            },
        });

        mockGetVolunteerAccess.mockResolvedValue(new VolunteerAccess({
            viewerUserId: 42,
            eventSlug: '2026',
            access,
            teams: kTeams,
            teamVisibility: new Map(),
            participations: [
                { userId: 20, teamId: 1, isLeader: false },
                { userId: 20, teamId: 3, isLeader: false },
            ],
            shifts: [],
        }));
    }

    beforeAll(() => {
        SetRecordErrorLogDeferDelegate(async () => {});
    });

    beforeEach(() => {
        mockGetEventState.mockReset();
        mockGetVolunteerAccess.mockReset();
        mockInvalidateCache.mockReset();
        mockLogRecord.mockReset();
        mockRequireAuth.mockReset();
    });

    it('updates multiple teams, trims/clears blank notes, and invalidates cache once', async () => {
        setupAccess([ 'crew', 'stewards' ]);

        const executedParams: unknown[][] = [];
        mockConnection.expect('beginTransaction', () => undefined);
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('commit', () => undefined);

        const result = await updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: '  Has venue keys  ' },
                { team: 'stewards', notes: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(mockRequireAuth).toHaveBeenCalledTimes(1);
        expect(executedParams[0]).toContain('Has venue keys');
        expect(executedParams[1]).toContain(null);
        expect(mockInvalidateCache).toHaveBeenCalledTimes(1);
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.volunteer', { eventId: 7, userId: 20 });
        expect(mockLogRecord).toHaveBeenCalledTimes(2);
    });

    it('performs no database writes if any target team fails authorization', async () => {
        setupAccess([ 'crew' ]);

        await expect(updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: 'Allowed' },
                { team: 'stewards', notes: 'Denied' },
            ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
