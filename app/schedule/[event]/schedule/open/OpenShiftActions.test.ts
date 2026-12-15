// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { claimOpenShift } from './OpenShiftActions';

const mockGetEligibleTeamIds = vi.fn();
const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockReadSetting = vi.fn();
const mockRequireScheduleAccess = vi.fn();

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
    requireScheduleAccess: (...args: unknown[]) => mockRequireScheduleAccess(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

vi.mock('./openShiftsData', async importOriginal => {
    const actual = await importOriginal<typeof import('./openShiftsData')>();
    return {
        ...actual,
        getEligibleTeamIds: (...args: unknown[]) => mockGetEligibleTeamIds(...args),
    };
});

describe('OpenShiftActions', () => {
    const mockConnection = useMockConnection();
    const kNow = Temporal.ZonedDateTime.from('2026-06-05T12:00:00Z[UTC]');
    const kFutureStart = '2026-06-05 14:00:00';
    const kFutureEnd = '2026-06-05 16:00:00';

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(true);
        mockGetEligibleTeamIds.mockReturnValue(new Set([ 3 ]));
        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: kNow,
            event: {
                id: 10,
                shortName: 'AnimeCon 2026',
                slug: '2026',
                timeZone: 'Europe/Amsterdam',
            },
            eventState: {},
            user: { id: 42 },
        });
    });

    it('rejects claiming when open shifts are disabled or volunteer is ineligible', async () => {
        mockReadSetting.mockResolvedValue(false);
        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'Open shifts are not enabled for this event.',
        });

        mockReadSetting.mockResolvedValue(true);
        mockGetEligibleTeamIds.mockReturnValue(new Set());
        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'You are not eligible to claim shifts.',
        });
    });

    it('rejects claiming own shifts or shifts from ineligible teams', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            end: kFutureEnd,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            userId: 42,
        }));
        mockConnection.expect('commit');

        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer available — someone else may have just claimed it.',
        });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            end: kFutureEnd,
            shiftId: 5,
            shiftName: 'Host Desk',
            start: kFutureStart,
            teamId: 99,
            teamName: 'Hosts',
            userId: 77,
        }));
        mockConnection.expect('commit');

        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer available — someone else may have just claimed it.',
        });
    });

    it('rejects claiming when the shift overlaps an existing assignment', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            end: kFutureEnd,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            userId: 77,
        }));
        mockConnection.expect('selectOneColumnOneRow', () => 999);
        mockConnection.expect('commit');

        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift overlaps with another shift on your schedule.',
        });
    });

    it('handles concurrent claim races and records successful claims', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            end: kFutureEnd,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            userId: 77,
        }));
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('update', () => 0);
        mockConnection.expect('commit');

        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer available — someone else may have just claimed it.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            end: kFutureEnd,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            userId: 77,
        }));
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        expect(await claimOpenShift({ event: '2026', scheduleId: 101 })).toEqual({
            close: true,
            refresh: true,
            success: true,
        });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleClaimShift');
    });
});
