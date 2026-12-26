// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from '../lib/access/VolunteerAccess';
import { buildTestEventState } from '@lib/test/eventState';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnInvalidateCache } from '@lib/test/cacheCapture';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { reportIncident, updateIncidentVisibility } from './DutyBookActions';

const mockInvalidateCache = spyOnInvalidateCache();
const mockLogRecord = spyOnRecordedLogs();
const mockRequireScheduleAccess = vi.fn();
const mockScheduleSummary = vi.fn();
const mockStoreBlobData = vi.fn();
spyOnAuthUser();

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireScheduleAccess(...args),
}));

vi.mock('@lib/scheduler/tasks/DutyBookSummaryTask', () => ({
    DutyBookSummaryTask: {
        Schedule: (...args: unknown[]) => mockScheduleSummary(...args),
    },
}));

vi.mock('@lib/database/BlobStore', () => ({
    storeBlobData: (...args: unknown[]) => mockStoreBlobData(...args),
}));

describe('DutyBookActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockRequireScheduleAccess.mockResolvedValue({
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026' },
            eventState: buildTestEventState({
                teams: [ { id: 3, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
            }),
            user: { id: 42 },
            volunteers: { canSeeDutyBook: () => true },
        });
    });

    it('rolls back the incident when storing a photo fails', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('insertReturningLastInsertedId', () => 99);
        mockConnection.expect('rollback');

        mockStoreBlobData.mockResolvedValueOnce(101);
        mockStoreBlobData.mockResolvedValueOnce(false);

        const photo = { base64: Buffer.from('test-image').toString('base64'),
            mimeType: 'image/webp' as const };
        const result = await reportIncident({
            event: '2026',
            incident: 'Spilled drink near Main Hall entrance.',
            photos: [ photo, photo ],
            team: 'stewards',
        });

        expect(result).toEqual({
            success: false,
            error: 'Couldn’t save one or more photos. Please try again.',
        });
        expect(mockStoreBlobData).toHaveBeenCalledTimes(2);
        expect(mockStoreBlobData.mock.calls[0][1]).toBeDefined();
        expect(mockStoreBlobData.mock.calls[1][1]).toBe(mockStoreBlobData.mock.calls[0][1]);
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockScheduleSummary).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });

    describe('updateIncidentVisibility', () => {
        function setupVisibilityAccess(canReadHidden: boolean) {
            const access = new AccessControl({
                grants: canReadHidden
                    ? [ {
                        permission: 'event.duty-book:read',
                        event: '2026',
                        team: 'stewards',
                    } ]
                    : [ /* none */ ],
            });

            const eventState = buildTestEventState({
                teams: [ { id: 3, slug: 'stewards', name: 'Stewards', enableDutyBook: true } ],
            });

            mockRequireScheduleAccess.mockResolvedValue({
                access,
                event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026' },
                eventState,
                user: { id: 42 },
                volunteers: new VolunteerAccess(eventState, 42, access),
            });
        }

        it('rejects callers without Duty Book read permission for the team', async () => {
            setupVisibilityAccess(/* canReadHidden= */ false);
            mockConnection.expect('selectOneRow', () => ({ teamId: 3 }));

            await expect(updateIncidentVisibility({
                event: '2026',
                hidden: true,
                id: 77,
            })).rejects.toThrow(/403/);

            expect(mockInvalidateCache).not.toHaveBeenCalled();
            expect(mockLogRecord).not.toHaveBeenCalled();
        });

        it('returns not found when the incident does not exist', async () => {
            setupVisibilityAccess(/* canReadHidden= */ true);
            mockConnection.expect('selectOneRow', () => undefined);

            await expect(updateIncidentVisibility({
                event: '2026',
                hidden: true,
                id: 77,
            })).rejects.toThrow(/404/);

            expect(mockInvalidateCache).not.toHaveBeenCalled();
            expect(mockLogRecord).not.toHaveBeenCalled();
        });

        it('updates visibility, invalidates cache, and logs when changed', async () => {
            setupVisibilityAccess(/* canReadHidden= */ true);
            mockConnection.expect('selectOneRow', () => ({ teamId: 3 }));
            mockConnection.expect('update', () => 1);

            const result = await updateIncidentVisibility({
                event: '2026',
                hidden: true,
                id: 77,
            });

            expect(result).toEqual({ success: true });
            expect(mockInvalidateCache).toHaveBeenCalledTimes(1);
            expect(mockInvalidateCache).toHaveBeenCalledWith('event.duty-book', { eventId: 10 });
            expect(mockLogRecord).toHaveBeenCalledTimes(1);
            expect(mockLogRecord.mock.calls[0][0].type).toBe('UpdateDutyBookIncidentVisibility');
            expect(mockLogRecord.mock.calls[0][0].parameters).toEqual({
                event: 'AnimeCon 2026',
                incidentId: 77,
            });
        });

        it('skips cache invalidation and logging when visibility is unchanged', async () => {
            setupVisibilityAccess(/* canReadHidden= */ true);
            mockConnection.expect('selectOneRow', () => ({ teamId: 3 }));
            mockConnection.expect('update', () => 0);

            const result = await updateIncidentVisibility({
                event: '2026',
                hidden: true,
                id: 77,
            });

            expect(result).toEqual({ success: true });
            expect(mockInvalidateCache).not.toHaveBeenCalled();
            expect(mockLogRecord).not.toHaveBeenCalled();
        });
    });
});
