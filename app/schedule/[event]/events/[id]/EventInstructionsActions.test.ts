// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnInvalidateCache } from '@lib/test/cacheCapture';
import { buildTestEventState } from '@lib/test/eventState';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

const mockInvalidateCache = spyOnInvalidateCache();
const mockLogRecord = spyOnRecordedLogs();
const mockRequireAuth = vi.fn();
spyOnAuthUser({ id: 42, firstName: 'Lead', name: 'Lead Volunteer' });

vi.mock('../../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

describe('EventInstructionsActions', () => {
    const mockConnection = useMockConnection();

    function setupAccess(editableTeamSlugs: string[]) {
        const access = new AccessControl({
            grants: editableTeamSlugs.map(team => ({
                permission: 'volunteers.shifts',
                operation: 'update',
                event: '2026',
                team,
            })),
        });

        const eventState = buildTestEventState({
            teams: [
                { id: 1, slug: 'crew', title: 'Crew' },
                { id: 3, slug: 'stewards', title: 'Stewards' },
            ],
            shifts: [
                { id: 101, teamId: 1, name: 'Hentai Voice Over (Crew)', activityId: 500 },
                { id: 102, teamId: 3, name: 'Hentai Voice Over (Stewards)', activityId: 500 },
            ],
            boundaryHours: { beforeStart: 0, afterEnd: 0 },
        });

        mockRequireAuth.mockResolvedValue({
            access,
            event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
            eventState,
            user: { id: 42 },
        });
    }

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('updates authorised shifts and invalidates per-shift caches', async () => {
        setupAccess([ 'crew', 'stewards' ]);

        mockConnection.expect('beginTransaction', () => undefined);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('commit', () => undefined);

        const result = await updateEventShiftInstructionsAction({
            event: '2026',
            updates: [
                { shiftId: 101, description: '  Check microphones  ' },
                { shiftId: 102, description: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.shifts', { eventId: 7, shiftId: 101 });
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.shifts', { eventId: 7, shiftId: 102 });
    });

    it('rejects unauthorised or unknown shifts without performing database writes', async () => {
        setupAccess([ 'crew' ]);

        await expect(updateEventShiftInstructionsAction({
            event: '2026',
            updates: [
                { shiftId: 101, description: 'Allowed' },
                { shiftId: 102, description: 'Denied' },
            ],
        })).rejects.toThrow(/403/);

        await expect(updateEventShiftInstructionsAction({
            event: '2026',
            updates: [ { shiftId: 999, description: 'Unknown shift' } ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
