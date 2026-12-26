// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { flushAfter } from '@lib/test/nextMocks';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnInvalidateCache } from '@lib/test/cacheCapture';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { zdt } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { cancelShiftOffer, decideShiftOffer, offerShift } from './VolunteerShiftOfferActions';

const mockInvalidateCache = spyOnInvalidateCache();
const mockLogRecord = spyOnRecordedLogs();
const mockPublish = vi.fn();
const mockReadSettings = vi.fn();
const mockRequireAuth = vi.fn();
spyOnAuthUser();

vi.mock('@lib/subscriptions', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/subscriptions')>();
    return {
        ...actual,
        Publish: (...args: unknown[]) => mockPublish(...args),
    };
});

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: async () => true,
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

function buildOfferRow(overrides?: Partial<{
    available: number;
    categoryTone: string | undefined;
    countsContribution: number;
    offerRequested: string | null;
    requireApproval: number;
    start: string;
    userId: number;
}>) {
    return {
        available: 0,
        categoryTone: undefined,
        countsContribution: 1,
        end: '2026-06-05 16:00:00',
        offerRequested: null,
        requireApproval: 0,
        shiftId: 5,
        shiftName: 'Steward Patrol',
        start: '2026-06-05 14:00:00',
        teamId: 3,
        teamName: 'Stewards',
        teamSlug: 'stewards',
        teamTitle: 'Steward Team',
        userId: 42,
        ...overrides,
    };
}

describe('VolunteerShiftOfferActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSettings.mockResolvedValue({
            'schedule-enable-shift-offers': true,
            'schedule-shift-offer-cutoff-minutes': 30,
        });
        mockRequireAuth.mockResolvedValue({
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: {},
            user: { id: 42 },
        });
    });

    it('requires approval when the team flag is on', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow({ requireApproval: 1 }));
        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(false);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        await flushAfter();
        expect(result).toEqual({
            close: true,
            redirect: '/schedule/2026/schedule?shift=101',
            refresh: true,
            success: true,
        });
        expect(mockPublish).toHaveBeenCalledWith(expect.objectContaining({
            type: 'ShiftOffer',
            typeId: 3,
            sourceUserId: 42,
        }));
    });

    it('rejects offering a shift inside the cut-off window', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow',
            () => buildOfferRow({ start: '2026-06-05 12:15:00' }));
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        await flushAfter();
        expect(result).toEqual({
            success: false,
            error:
                'This shift starts too soon to offer to anyone. Swap directly with a ' +
                'teammate or contact a team lead.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockPublish).not.toHaveBeenCalled();
    });

    it('blocks offering when an active pending outgoing swap exists, but ignores stale ones',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow());
        mockConnection.expect('selectManyRows', () => [
            {
                liveTargetUserId: 99,
                requesterUserId: 42,
                targetStart: '2026-06-05 16:00:00',
                targetUserId: 99,
            },
        ]);
        mockConnection.expect('commit');

        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'Cancel your pending swap before offering this shift.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();

        // Stale pending swap (target shift already started) does not block offering:
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow());
        mockConnection.expect('selectManyRows', () => [
            {
                liveTargetUserId: 99,
                requesterUserId: 42,
                targetStart: '2026-06-05 11:00:00',
                targetUserId: 99,
            },
        ]);
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(true);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            close: true,
            redirect: '/schedule/2026/schedule?shift=101',
            refresh: true,
            success: true,
        });
    });

    it('auto-publishes a shift offer when team approval is off and outside the cut-off',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow());
        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(true);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await offerShift({ event: '2026', scheduleId: 101 });
        await flushAfter();
        expect(result).toEqual({
            close: true,
            redirect: '/schedule/2026/schedule?shift=101',
            refresh: true,
            success: true,
        });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockPublish).not.toHaveBeenCalled();
    });

    it('rejects offering a shift owned by someone else, already started, or already offered',
        async () =>
    {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow({ userId: 99 }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer assigned to you.',
        });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow',
            () => buildOfferRow({ start: '2026-06-05 11:00:00' }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift has already started or finished.',
        });

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow',
            () => buildOfferRow({ offerRequested: '2026-06-05 12:00:00' }));
        mockConnection.expect('commit');
        expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'An offer has already been requested for this shift.',
        });
    });

    it('cancels a pending or approved shift offer and handles concurrent claims', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow({ available: 1 }));
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const result = await cancelShiftOffer({ event: '2026', scheduleId: 101 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockReadSettings).not.toHaveBeenCalled();
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleCancelShiftOffer');

        // Concurrent claim race: update affects 0 rows.
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildOfferRow({ available: 1 }));
        mockConnection.expect('update', () => 0);
        mockConnection.expect('commit');

        expect(await cancelShiftOffer({ event: '2026', scheduleId: 101 })).toEqual({
            success: false,
            error: 'This shift is no longer assigned to you. Someone may have claimed it.',
        });
    });

    it('enforces team update access and atomically approves or declines offers', async () => {
        const notifySpy = vi.spyOn(VolunteerNotifier.prototype, 'notifyShiftOfferDecision')
            .mockResolvedValue(undefined);

        // 1. Lead of another team is rejected with zero writes
        mockRequireAuth.mockResolvedValueOnce({
            access: new AccessControl({
                grants: [ { event: '2026', permission: 'volunteers.schedules:update', team: 'crew' } ],
            }),
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: {},
            user: { id: 99 },
        });
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow',
            () => buildOfferRow({ offerRequested: '2026-06-05 11:00:00' }));
        mockConnection.expect('commit');

        await expect(decideShiftOffer({ approved: true, event: '2026', scheduleId: 101 }))
            .rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;403');
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(notifySpy).not.toHaveBeenCalled();

        // 2. Authorised lead approves offer atomically and notifies the volunteer
        mockRequireAuth.mockResolvedValueOnce({
            access: new AccessControl({
                grants: [
                    { event: '2026', permission: 'volunteers.schedules:update', team: 'stewards' },
                ],
            }),
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: {},
            user: { id: 99 },
        });
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow',
            () => buildOfferRow({ offerRequested: '2026-06-05 11:00:00' }));
        mockConnection.expect('update', (_query, params) => {
            expect(params[0]).toBe(true);
            return 1;
        });
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const approved = await decideShiftOffer({ approved: true, event: '2026', scheduleId: 101 });
        await flushAfter();
        expect(approved).toEqual({ refresh: true, success: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(notifySpy).toHaveBeenCalledTimes(1);
        notifySpy.mockRestore();
    });

    it('rejects offering non-contributing or toned shifts', async () => {
        for (const row of [
            buildOfferRow({ countsContribution: 0 }),
            buildOfferRow({ categoryTone: 'Organisation' }),
        ]) {
            mockConnection.expect('beginTransaction');
            mockConnection.expect('selectOneRow', () => row);
            mockConnection.expect('commit');

            expect(await offerShift({ event: '2026', scheduleId: 101 })).toEqual({
                success: false,
                error: 'This shift cannot be offered for cover.',
            });
        }
        expect(mockInvalidateCache).not.toHaveBeenCalled();
    });
});
