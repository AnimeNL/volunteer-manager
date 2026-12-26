// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnInvalidateCache } from '@lib/test/cacheCapture';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { buildTestEvent, buildTestEventState, ms, zdt } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { cancelBackupShift, offerBackupShift } from './BackupOfferActions';

const mockInvalidateCache = spyOnInvalidateCache();
const mockLogRecord = spyOnRecordedLogs();
const mockReadSetting = vi.fn();
const mockReadSettings = vi.fn();
const mockRequireAuth = vi.fn();
spyOnAuthUser();

vi.mock('../../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

function makeAuth(options?: {
    backupDemand?: { startMs: number; endMs: number; volunteers: number }[];
    currentTime?: string;
    startTime?: string;
    endTime?: string;
    multiTeam?: boolean;
}) {
    const event = buildTestEvent({
        id: 10,
        startTime: zdt(options?.startTime ?? '2026-06-06T09:00:00+02:00'),
        endTime: zdt(options?.endTime ?? '2026-06-06T18:00:00+02:00'),
    });
    const backupDemand = options?.backupDemand ?? [
        {
            startMs: event.startTime.epochMilliseconds,
            endMs: event.endTime.epochMilliseconds,
            volunteers: 2,
        },
    ];

    const teams = options?.multiTeam
        ? [
            { id: 3, slug: 'stewards', name: 'Stewards' },
            { id: 4, slug: 'crew', name: 'Crew' },
        ]
        : [ { id: 3, slug: 'stewards', name: 'Stewards' } ];

    const shifts = options?.multiTeam
        ? [
            {
                id: 100,
                teamId: 3,
                name: 'Backup (Stewards)',
                categoryName: 'Backup',
                demand: backupDemand,
            },
            {
                id: 200,
                teamId: 4,
                name: 'Backup (Crew)',
                categoryName: 'Backup',
                demand: backupDemand,
            },
        ]
        : [
            {
                id: 100,
                teamId: 3,
                name: 'Backup',
                categoryName: 'Backup',
                demand: backupDemand,
            },
        ];

    const eventState = buildTestEventState({
        event,
        teams,
        shifts,
        volunteers: [
            {
                id: 42,
                participations: teams.map(team => ({ teamId: team.id, roleId: 1 })),
            },
        ],
    });

    return {
        currentTime: zdt(options?.currentTime ?? '2026-06-06T08:30:00+02:00'),
        event,
        eventState,
        user: { id: 42 },
    };
}

describe('BackupOfferActions', () => {
    const mockConnection = useMockConnection();
    const kSlotStartMs = ms('2026-06-06T10:00:00+02:00');

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(30);
        mockReadSettings.mockResolvedValue({
            'schedule-backup-offers-daily-limit': 2,
            'schedule-enable-backup-offers': true,
        });
        mockRequireAuth.mockResolvedValue(makeAuth());
    });

    it('rejects overlapping shifts, daily limits, and full windows', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => 77);
        mockConnection.expect('commit');
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'That window overlaps with another shift on your schedule.',
            });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnManyRows', () => [
            '2026-06-06 09:00:00',
            '2026-06-06 11:00:00',
        ]);
        mockConnection.expect('commit');
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'You’ve already reached the daily limit for extra backup shifts.',
            });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnManyRows', () => []);
        mockConnection.expect('selectOneColumnOneRow', () => 2);
        mockConnection.expect('commit');
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Enough volunteers have already signed up for that window.',
            });
    });

    it('rejects backup offers outside configured shift demand', async () => {
        mockRequireAuth.mockResolvedValueOnce(makeAuth({
            currentTime: '2026-06-06T07:30:00+02:00',
            startTime: '2026-06-06T08:00:00+02:00',
            endTime: '2026-06-06T18:00:00+02:00',
            backupDemand: [
                {
                    startMs: ms('2026-06-06T09:00:00+02:00'),
                    endMs: ms('2026-06-06T18:00:00+02:00'),
                    volunteers: 2,
                },
            ],
        }));

        const outsideDemandStartMs = ms('2026-06-06T08:00:00+02:00');
        expect(await offerBackupShift({ event: '2026', startMs: outsideDemandStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Backup cover is not needed during that window.',
            });

        mockRequireAuth.mockResolvedValueOnce(makeAuth({ backupDemand: [] }));
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Backup cover is not needed during that window.',
            });
    });

    it('counts daily backup limits across all teams for multi-team volunteers', async () => {
        mockRequireAuth.mockResolvedValueOnce(makeAuth({ multiTeam: true }));

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnManyRows', (_query, params) => {
            expect(params).toContain(100);
            expect(params).toContain(200);
            return [ '2026-06-06 09:00:00', '2026-06-06 11:00:00' ];
        });
        mockConnection.expect('commit');

        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'You’ve already reached the daily limit for extra backup shifts.',
            });
    });

    it('rejects cancelling a lead-assigned backup shift', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            shiftId: 100,
            start: '2026-06-06 08:00:00',
            userId: 42,
        }));
        mockConnection.expect('selectOneColumnManyRows', () => []);
        mockConnection.expect('commit');

        expect(await cancelBackupShift({ event: '2026', scheduleId: 502 })).toEqual({
            success: false,
            error:
                'Only backup shifts you offered yourself can be cancelled. Please contact a team ' +
                'lead.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });

    it('rejects cancelling a backup shift within the cut-off window', async () => {
        mockRequireAuth.mockResolvedValueOnce(makeAuth({
            currentTime: '2026-06-06T09:35:00+02:00',
        }));

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            shiftId: 100,
            start: '2026-06-06 08:00:00',
            userId: 42,
        }));
        mockConnection.expect('commit');

        expect(await cancelBackupShift({ event: '2026', scheduleId: 501 })).toEqual({
            success: false,
            error: 'This backup shift starts too soon to cancel here. Please contact a team lead.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
