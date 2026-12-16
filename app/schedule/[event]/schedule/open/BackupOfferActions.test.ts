// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { offerBackupShift } from './BackupOfferActions';

const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockReadSettings = vi.fn();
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
            firstName: 'Sara',
            lastName: 'Visser',
            name: 'Sara Visser',
            nameOrFirstName: 'Sara',
            username: 'sara@animecon.nl',
        },
    });

    return {
        ...actual,
        getAuthenticationContext: async () => context,
    };
});

vi.mock('../../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

describe('BackupOfferActions', () => {
    const mockConnection = useMockConnection();
    const kNow = Temporal.ZonedDateTime.from('2026-06-06T08:30:00+02:00[Europe/Amsterdam]');
    const kEventStart = Temporal.ZonedDateTime.from('2026-06-06T09:00:00+02:00[Europe/Amsterdam]');
    const kEventEnd = Temporal.ZonedDateTime.from('2026-06-06T18:00:00+02:00[Europe/Amsterdam]');
    const kSlotStartMs = Temporal.ZonedDateTime.from('2026-06-06T10:00:00+02:00[Europe/Amsterdam]')
        .epochMilliseconds;

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSettings.mockResolvedValue({
            'schedule-backup-offers-daily-limit': 2,
            'schedule-enable-backup-offers': true,
        });
        mockRequireAuth.mockResolvedValue({
            currentTime: kNow,
            event: {
                endTime: kEventEnd,
                id: 10,
                shortName: 'AnimeCon 2026',
                slug: '2026',
                startTime: kEventStart,
                timeZone: 'Europe/Amsterdam',
            },
            eventState: {
                timeZone: 'Europe/Amsterdam',
                shifts: {
                    getShift: (id: number) => id === 100
                        ? { id: 100, isBackup: true, name: 'Backup' }
                        : undefined,
                    getShifts: () => [
                        { id: 100, isBackup: true, name: 'Backup', teamId: 3 },
                    ],
                },
                volunteers: {
                    getTeam: (id: number) => id === 3
                        ? { id: 3, enableScheduling: true, name: 'Stewards' }
                        : undefined,
                    getVolunteer: () => ({
                        participations: [{ teamId: 3, roleId: 1 }],
                    }),
                },
            },
            user: { id: 42 },
        });
    });

    it('rejects backup offers when the setting is disabled', async () => {
        mockReadSettings.mockResolvedValue({
            'schedule-backup-offers-daily-limit': 2,
            'schedule-enable-backup-offers': false,
        });

        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Backup offers are not enabled for this event.',
            });
    });

    it('creates a 1-hour backup shift when all guardrails pass', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnManyRows', () => []);
        mockConnection.expect('selectOneColumnOneRow', () => 1);
        mockConnection.expect('insertReturningLastInsertedId', () => 501);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 });
        expect(result).toEqual({
            close: true,
            redirect: '/schedule/2026/schedule?shift=501',
            refresh: true,
            success: true,
        });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
    });

    it('rejects overlapping shifts, daily limits, and full windows', async () => {
        // Overlap
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => 77);
        mockConnection.expect('commit');
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'That window overlaps with another shift on your schedule.',
            });

        // Daily limit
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

        // >= 3 volunteers already on backup
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnManyRows', () => []);
        mockConnection.expect('selectOneColumnOneRow', () => 3);
        mockConnection.expect('commit');
        expect(await offerBackupShift({ event: '2026', startMs: kSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Enough volunteers have already signed up for that window.',
            });
    });

    it('rejects backup offers during overnight closed hours (02:00–08:00)', async () => {
        mockRequireAuth.mockResolvedValueOnce({
            currentTime: Temporal.ZonedDateTime.from('2026-06-07T00:30:00+02:00[Europe/Amsterdam]'),
            event: {
                endTime: Temporal.ZonedDateTime.from('2026-06-07T09:00:00+02:00[Europe/Amsterdam]'),
                id: 10,
                shortName: 'AnimeCon 2026',
                slug: '2026',
                startTime: Temporal.ZonedDateTime.from(
                    '2026-06-07T01:00:00+02:00[Europe/Amsterdam]'),
                timeZone: 'Europe/Amsterdam',
            },
            eventState: {
                timeZone: 'Europe/Amsterdam',
                shifts: {
                    getShift: (id: number) => id === 100
                        ? { id: 100, isBackup: true, name: 'Backup' }
                        : undefined,
                    getShifts: () => [
                        { id: 100, isBackup: true, name: 'Backup', teamId: 3 },
                    ],
                },
                volunteers: {
                    getTeam: (id: number) => id === 3
                        ? { id: 3, enableScheduling: true, name: 'Stewards' }
                        : undefined,
                    getVolunteer: () => ({
                        participations: [{ teamId: 3, roleId: 1 }],
                    }),
                },
            },
            user: { id: 42 },
        });

        const closedSlotStartMs = Temporal.ZonedDateTime.from(
            '2026-06-07T03:00:00+02:00[Europe/Amsterdam]').epochMilliseconds;

        expect(await offerBackupShift({ event: '2026', startMs: closedSlotStartMs, teamId: 3 }))
            .toEqual({
                success: false,
                error: 'Backup shifts cannot be offered while the venue is closed.',
            });
    });

    it('counts daily backup limits across all teams for multi-team volunteers', async () => {
        mockRequireAuth.mockResolvedValueOnce({
            currentTime: kNow,
            event: {
                endTime: kEventEnd,
                id: 10,
                shortName: 'AnimeCon 2026',
                slug: '2026',
                startTime: kEventStart,
                timeZone: 'Europe/Amsterdam',
            },
            eventState: {
                timeZone: 'Europe/Amsterdam',
                shifts: {
                    getShift: (id: number) => id === 100
                        ? { id: 100, isBackup: true, name: 'Backup' }
                        : undefined,
                    getShifts: (filter?: { teamId?: number }) => {
                        const all = [
                            { id: 100, isBackup: true, name: 'Stewards Backup', teamId: 3 },
                            { id: 200, isBackup: true, name: 'Crew Backup', teamId: 4 },
                        ];
                        return filter?.teamId !== undefined
                            ? all.filter(shift => shift.teamId === filter.teamId)
                            : all;
                    },
                },
                volunteers: {
                    getTeam: (id: number) => id === 3
                        ? { id: 3, enableScheduling: true, name: 'Stewards' }
                        : undefined,
                    getVolunteer: () => ({
                        participations: [
                            { teamId: 3, roleId: 1 },
                            { teamId: 4, roleId: 1 },
                        ],
                    }),
                },
            },
            user: { id: 42 },
        });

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
});
