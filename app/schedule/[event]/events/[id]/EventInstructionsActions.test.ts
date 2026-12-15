// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { buildTestEventState } from '@lib/test/eventState';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

const mockGetEventState = vi.fn();
const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockRequireAuth = vi.fn();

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
    };
});

vi.mock('../../lib/access', () => ({
    requireScheduleAccess: async (...args: unknown[]) => {
        const result = await mockRequireAuth(...args);
        const eventState = await mockGetEventState(result.event);
        return {
            ...result,
            eventState,
        };
    },
}));

describe('EventInstructionsActions', () => {
    const mockConnection = useMockConnection();

    const kTeams = [
        { id: 1, slug: 'crew', title: 'Crew' },
        { id: 3, slug: 'stewards', title: 'Stewards' },
    ];

    function setupAccess(editableTeamSlugs: string[]) {
        const access = new AccessControl({
            grants: editableTeamSlugs.map(team => ({
                permission: 'volunteers.shifts',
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

        const eventState = buildTestEventState({
            teams: kTeams,
            shifts: [
                { id: 101, teamId: 1, name: 'Hentai Voice Over (Crew)', activityId: 500 },
                { id: 102, teamId: 3, name: 'Hentai Voice Over (Stewards)', activityId: 500 },
            ],
            boundaryHours: { beforeStart: 0, afterEnd: 0 },
        });

        mockGetEventState.mockResolvedValue(eventState);
    }

    beforeEach(() => {
        mockGetEventState.mockReset();
        mockInvalidateCache.mockReset();
        mockLogRecord.mockReset();
        mockRequireAuth.mockReset();
    });

    it('updates authorized shifts, trims/clears blank descriptions, and invalidates cache', async () => {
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

        const result = await updateEventShiftInstructionsAction({
            event: '2026',
            updates: [
                { shiftId: 101, description: '  Check microphones  ' },
                { shiftId: 102, description: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(mockRequireAuth).toHaveBeenCalledTimes(1);
        expect(executedParams[0]).toContain('Check microphones');
        expect(executedParams[1]).toContain(null);
        expect(mockInvalidateCache).toHaveBeenCalledTimes(2);
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.shifts', { eventId: 7, shiftId: 101 });
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.shifts', { eventId: 7, shiftId: 102 });
        expect(mockLogRecord).toHaveBeenCalledTimes(2);
    });

    it('performs no database writes if any target team fails authorization', async () => {
        setupAccess([ 'crew' ]);

        await expect(updateEventShiftInstructionsAction({
            event: '2026',
            updates: [
                { shiftId: 101, description: 'Allowed' },
                { shiftId: 102, description: 'Denied' },
            ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });

    it('rejects unknown shift IDs without performing database writes', async () => {
        setupAccess([ 'crew', 'stewards' ]);

        await expect(updateEventShiftInstructionsAction({
            event: '2026',
            updates: [
                { shiftId: 999, description: 'Unknown shift' },
            ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
