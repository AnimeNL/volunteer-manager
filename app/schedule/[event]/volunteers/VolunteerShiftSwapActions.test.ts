// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildTestEventState, ms, zdt } from '@lib/test/eventState';
import { spyOnAuthUser } from '@lib/test/authMock';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { cancelShiftSwap, createShiftSwap, respondShiftSwap } from './VolunteerShiftSwapActions';

const mockGetTeam = vi.fn();
const mockInvalidateCache = vi.fn();
const mockLogRecord = spyOnRecordedLogs();
const mockReadSetting = vi.fn();
const mockRequireAuth = vi.fn();
spyOnAuthUser();

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        getTeam: (...args: unknown[]) => mockGetTeam(...args),
        invalidateCache: (...args: unknown[]) => mockInvalidateCache(...args),
    };
});

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireAuth(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
}));

function buildSwapEventState(options?: { enableShiftSwaps?: boolean }) {
    return buildTestEventState({
        assignments: [
            {
                id: 101,
                shiftId: 1,
                userId: 42,
                startMs: ms('2026-06-05T14:00:00Z'),
                endMs: ms('2026-06-05T16:00:00Z'),
            },
            {
                id: 102,
                shiftId: 2,
                userId: 99,
                startMs: ms('2026-06-06T11:00:00Z'),
                endMs: ms('2026-06-06T13:00:00Z'),
            },
            {
                id: 103,
                shiftId: 3,
                userId: 99,
                startMs: ms('2026-06-05T16:30:00Z'),
                endMs: ms('2026-06-05T18:00:00Z'),
            },
            {
                id: 104,
                shiftId: 4,
                userId: 99,
                startMs: ms('2026-06-06T15:00:00Z'),
                endMs: ms('2026-06-06T16:00:00Z'),
            },
            {
                id: 105,
                shiftId: 1,
                userId: 42,
                startMs: ms('2026-06-05T16:00:00Z'),
                endMs: ms('2026-06-05T17:30:00Z'),
            },
            {
                id: 106,
                shiftId: 1,
                userId: 99,
                startMs: ms('2026-06-07T14:00:00Z'),
                endMs: ms('2026-06-07T16:00:00Z'),
            },
            {
                id: 107,
                shiftId: 1,
                userId: 42,
                startMs: ms('2026-06-07T14:00:00Z'),
                endMs: ms('2026-06-07T16:00:00Z'),
            },
        ],
        shifts: [
            { id: 1, teamId: 3, name: 'Registration Desk', countsContribution: true },
            { id: 2, teamId: 3, name: 'Game Room', countsContribution: true },
            { id: 3, teamId: 3, name: 'Main Hall', countsContribution: true },
            { id: 4, teamId: 3, name: 'Photo Shoot', countsContribution: false },
        ],
        teams: [
            {
                id: 3,
                slug: 'stewards',
                name: 'Stewards',
                enableShiftSwaps: options?.enableShiftSwaps ?? true,
            },
        ],
        volunteers: [
            { id: 42, name: 'Alex', participations: [ { roleId: 1, teamId: 3 } ] },
            { id: 99, name: 'Ben', participations: [ { roleId: 1, teamId: 3 } ] },
        ],
    });
}

function buildDbShiftRow(overrides?: Partial<{
    available: number;
    countsContribution: number;
    enableShiftSwaps: number;
    end: string;
    offerRequested: string | null;
    shiftId: number;
    shiftName: string;
    start: string;
    userId: number;
}>) {
    return {
        available: 0,
        countsContribution: 1,
        enableShiftSwaps: 1,
        end: '2026-06-05 16:00:00',
        offerRequested: null,
        shiftId: 1,
        shiftName: 'Registration Desk',
        start: '2026-06-05 14:00:00',
        teamId: 3,
        teamName: 'Stewards',
        userId: 42,
        ...overrides,
    };
}

describe('VolunteerShiftSwapActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockReadSetting.mockResolvedValue(true);
        mockGetTeam.mockResolvedValue({ domain: 'stewards.animecon.nl', id: 3 });
        mockRequireAuth.mockResolvedValue({
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: buildSwapEventState(),
            user: { id: 42 },
        });
    });

    it('creates a swap invite using the shared team environment domain', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('insertReturningLastInsertedId', () => 77);
        mockConnection.expect('commit');

        const result = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 101,
            targetScheduleId: 102,
        });

        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.swapId).toBe(77);
            expect(result.swapUrl).toMatch(
                /^https:\/\/stewards\.animecon\.nl\/schedule\/2026\/swap\/[A-Za-z0-9_-]{16,}$/);
        }
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleShiftSwapRequested');
    });

    it('auto-expires stale pending swaps while still blocking active ones', async () => {
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => [
            // Target already started
            { liveTargetUserId: 99, requesterUserId: 42, swapId: 11,
                targetStart: '2026-06-05 11:00:00', targetUserId: 99 },
            // Target deleted (left join null)
            { liveTargetUserId: null, requesterUserId: 42, swapId: 12,
                targetStart: null, targetUserId: 99 },
            // Target reassigned
            { liveTargetUserId: 88, requesterUserId: 42, swapId: 13,
                targetStart: '2026-06-06 11:00:00', targetUserId: 99 },
        ]);
        mockConnection.expect('update', () => 3);
        mockConnection.expect('insertReturningLastInsertedId', () => 78);
        mockConnection.expect('commit');

        const created = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 101,
            targetScheduleId: 102,
        });
        expect(created.success).toBe(true);

        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectManyRows', () => [
            { liveTargetUserId: 99, requesterUserId: 42, swapId: 14,
                targetStart: '2026-06-06 11:00:00', targetUserId: 99 },
        ]);
        mockConnection.expect('commit');

        const blocked = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 101,
            targetScheduleId: 102,
        });
        expect(blocked).toEqual({
            success: false,
            error: 'You already have a pending swap for this shift.',
        });
    });

    it('rejects non-contributing shifts and overlapping shifts when creating a swap', async () => {
        const nonContrib = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 101,
            targetScheduleId: 104,
        });
        expect(nonContrib).toEqual({
            success: false,
            error: 'Only contributing shifts can be swapped.',
        });

        const clashing = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 101,
            targetScheduleId: 103,
        });
        expect(clashing).toEqual({
            success: false,
            error: 'These shifts overlap with an existing shift.',
        });

        const identical = await createShiftSwap({
            event: '2026',
            requesterScheduleId: 107,
            targetScheduleId: 106,
        });
        expect(identical).toEqual({
            success: false,
            error: 'You’re already scheduled for this exact shift.',
        });
    });

    it('rejects acceptance from anyone other than the intended recipient', async () => {
        mockConnection.expect('selectOneRow', () => ({
            requesterScheduleId: 101,
            requesterUserId: 42,
            status: 'Pending',
            swapId: 77,
            targetScheduleId: 102,
            targetUserId: 99,
            teamId: 3,
        }));

        const result = await respondShiftSwap({
            accept: true,
            event: '2026',
            token: 'token12345678',
        });

        expect(result).toEqual({
            success: false,
            error: 'This swap invite could not be found.',
        });
    });

    it('atomically swaps both shifts, logs Swapped mutations, and invalidates cache', async () => {
        mockRequireAuth.mockResolvedValue({
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: buildSwapEventState(),
            user: { id: 99 },
        });

        mockConnection.expect('selectOneRow', () => ({
            requesterScheduleId: 101,
            requesterUserId: 42,
            status: 'Pending',
            swapId: 77,
            targetScheduleId: 102,
            targetUserId: 99,
            teamId: 3,
        }));
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildDbShiftRow());
        mockConnection.expect('selectOneRow', () => buildDbShiftRow({
            end: '2026-06-06 13:00:00',
            shiftId: 2,
            shiftName: 'Game Room',
            start: '2026-06-06 11:00:00',
            userId: 99,
        }));
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('selectOneColumnOneRow', () => undefined);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('update', () => 1);
        mockConnection.expect('insert', () => 2);
        mockConnection.expect('commit');

        const result = await respondShiftSwap({
            accept: true,
            event: '2026',
            token: 'token12345678',
        });

        expect(result).toEqual({ refresh: true, success: true });
        expect(mockInvalidateCache).toHaveBeenCalledWith('event.schedule', { eventId: 10 });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleShiftSwapAccepted');
    });

    it('rejects acceptance when a shift has already started or now clashes', async () => {
        mockRequireAuth.mockResolvedValue({
            currentTime: zdt('2026-06-05T14:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: buildSwapEventState(),
            user: { id: 99 },
        });

        mockConnection.expect('selectOneRow', () => ({
            requesterScheduleId: 101,
            requesterUserId: 42,
            status: 'Pending',
            swapId: 77,
            targetScheduleId: 102,
            targetUserId: 99,
            teamId: 3,
        }));
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildDbShiftRow());
        mockConnection.expect('selectOneRow', () => buildDbShiftRow({
            end: '2026-06-06 13:00:00',
            shiftId: 2,
            shiftName: 'Game Room',
            start: '2026-06-06 11:00:00',
            userId: 99,
        }));
        mockConnection.expect('commit');

        const started = await respondShiftSwap({
            accept: true,
            event: '2026',
            token: 'token12345678',
        });

        expect(started).toEqual({
            success: false,
            error: 'One of these shifts has already started.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
    });

    it('rejects acceptance when either shift is offered for cover or awaiting approval', async () => {
        mockRequireAuth.mockResolvedValue({
            currentTime: zdt('2026-06-05T12:00:00Z', 'UTC'),
            event: { id: 10, shortName: 'AnimeCon 2026', slug: '2026',
                timeZone: 'Europe/Amsterdam' },
            eventState: buildSwapEventState(),
            user: { id: 99 },
        });

        mockConnection.expect('selectOneRow', () => ({
            requesterScheduleId: 101,
            requesterUserId: 42,
            status: 'Pending',
            swapId: 77,
            targetScheduleId: 102,
            targetUserId: 99,
            teamId: 3,
        }));
        mockConnection.expect('beginTransaction');
        mockConnection.expect('selectOneRow', () => buildDbShiftRow({ available: 1 }));
        mockConnection.expect('selectOneRow', () => buildDbShiftRow({
            end: '2026-06-06 13:00:00',
            shiftId: 2,
            shiftName: 'Game Room',
            start: '2026-06-06 11:00:00',
            userId: 99,
        }));
        mockConnection.expect('commit');

        const result = await respondShiftSwap({
            accept: true,
            event: '2026',
            token: 'token12345678',
        });

        expect(result).toEqual({
            success: false,
            error: 'One of these shifts is currently offered for cover and can no longer be swapped.',
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
    });

    it('allows the requester to cancel a pending swap invite', async () => {
        mockConnection.expect('selectOneRow', () => ({
            requesterScheduleId: 101,
            targetScheduleId: 102,
            teamId: 3,
        }));
        mockConnection.expect('update', () => 1);

        const result = await cancelShiftSwap({ event: '2026', swapId: 77 });
        expect(result).toEqual({ refresh: true, success: true });
        expect(mockLogRecord).toHaveBeenCalledTimes(1);
        expect(mockLogRecord.mock.calls[0][0].type).toBe('ScheduleShiftSwapCancelled');
    });
});
