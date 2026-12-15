// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { cancelShiftOffer, offerShift } from './VolunteerShiftOfferActions';

const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockPublish = vi.fn();
const mockReadSetting = vi.fn();
const mockReadSettings = vi.fn();
const mockRequireAuth = vi.fn();

vi.mock('@lib/subscriptions', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/subscriptions')>();
    return {
        ...actual,
        Publish: (...args: unknown[]) => mockPublish(...args),
    };
});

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

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

describe('VolunteerShiftOfferActions', () => {
    const mockConnection = useMockConnection();
    const kNow = Temporal.ZonedDateTime.from('2026-06-05T12:00:00Z[UTC]');
    const kFutureStart = '2026-06-05 14:00:00';
    const kSoonStart = '2026-06-05 12:15:00';
    const kFutureEnd = '2026-06-05 16:00:00';
    const kPastStart = '2026-06-05 11:00:00';
    const kOfferRequested = '2026-06-05 12:00:00';

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(true);
        mockReadSettings.mockResolvedValue({
            'schedule-enable-shift-offers': true,
            'schedule-shift-offer-approval-cutoff-minutes': 30,
        });
        mockRequireAuth.mockResolvedValue({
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

    it('rejects offering when the setting is disabled', async () => {
        mockReadSettings.mockResolvedValue({
            'schedule-enable-shift-offers': false,
            'schedule-shift-offer-approval-cutoff-minutes': 30,
        });

        const offerResult = await offerShift({ event: '2026', scheduleId: 101 });
        expect(offerResult).toEqual({
            success: false,
            error: 'Shift offers are not enabled for this event.',
        });
    });

    it('records a shift offer requiring lead approval when the team flag is enabled', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 1,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockPublish).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ShiftOffer',
            typeId: 3,
            sourceUserId: 42,
        }));
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleOfferShift');
        expect(mockLogRecord.mock.calls[0][0].parameters).toEqual({
            event: 'AnimeCon 2026',
            shift: 'Steward Patrol',
            team: 'Stewards',
        });
    });

    it('auto-publishes a shift offer when team approval is off and outside the cut-off',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(1);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockPublish).not.toHaveBeenCalled();
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleOfferShift');
    });

    it('requires lead approval when team approval is off but shift is within the cut-off',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kSoonStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(0);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockPublish).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ShiftOffer',
            typeId: 3,
            sourceUserId: 42,
        }));
    });

    it('rejects offering a shift owned by someone else, already started, or already offered',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 99,
        }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer assigned to you.',
        });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kPastStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift has already started or finished.',
        });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: kOfferRequested,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'An offer has already been requested for this shift.',
        });
    });

    it('cancels a pending or approved shift offer and handles concurrent claims', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 1,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await cancelShiftOffer({ event: '2026', scheduleId: 101 });
        expect(result).toEqual({ success: true, refresh: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleCancelShiftOffer');

        // Concurrent claim race: update affects 0 rows.
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 1,
            end: kFutureEnd,
            offerRequested: null,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', () => 0);
        mockConnection.expect('commit');

        expect(await cancelShiftOffer({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer assigned to you. Someone may have claimed it.',
        });
    });

    it('allows cancelling an existing offer even when new shift offers are disabled', async () => {
        mockReadSetting.mockResolvedValue(false);

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => ({
            available: 0,
            end: kFutureEnd,
            offerRequested: kOfferRequested,
            requireApproval: 0,
            shiftId: 5,
            shiftName: 'Steward Patrol',
            start: kFutureStart,
            teamId: 3,
            teamName: 'Stewards',
            teamSlug: 'stewards',
            teamTitle: 'Steward Team',
            userId: 42,
        }));
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        expect(await cancelShiftOffer({ event: '2026', scheduleId: 101 })).toEqual({
            success: true,
            refresh: true,
        });
    });
});
