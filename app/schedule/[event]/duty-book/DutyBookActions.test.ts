// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildTestEventState } from '@lib/test/eventState';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { reportIncident } from './DutyBookActions';

const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockRequireScheduleAccess = vi.fn();
const mockScheduleSummary = vi.fn();
const mockStoreBlobData = vi.fn();
spyOnAuthUser();

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireScheduleAccess(...args),
}));

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        invalidateCache: (...args: unknown[]) => mockInvalidateCache(...args),
    };
});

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
});
