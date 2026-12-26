// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ShiftSwapStore } from './ShiftSwapStore';
import { buildTestEvent, buildTestEventState, ms } from '@lib/test/eventState';

const kEvent = buildTestEvent({ id: 10, slug: '2026' });
const kNowMs = ms('2026-06-05T12:00:00Z');
const mkAssignment = (
    id: number, shiftId: number, userId: number, start: string, end: string) => ({
    id, shiftId, userId, startMs: ms(start), endMs: ms(end),
});

function buildStore(extraAssignments: ReturnType<typeof mkAssignment>[] = []) {
    const eventState = buildTestEventState({
        assignments: [
            mkAssignment(101, 1, 42, '2026-06-05T14:00:00Z', '2026-06-05T16:00:00Z'),
            mkAssignment(102, 2, 99, '2026-06-06T11:00:00Z', '2026-06-06T13:00:00Z'),
            ...extraAssignments,
        ],
        shifts: [
            { id: 1, teamId: 3, name: 'Registration Desk', countsContribution: true },
            { id: 2, teamId: 3, name: 'Game Room', countsContribution: true },
        ],
        teams: [ { id: 3, slug: 'stewards', name: 'Stewards', enableShiftSwaps: true } ],
        volunteers: [
            { id: 42, name: 'Alex', participations: [ { roleId: 1, teamId: 3 } ] },
            { id: 99, name: 'Ben', participations: [ { roleId: 1, teamId: 3 } ] },
        ],
    });

    return new ShiftSwapStore(kEvent, eventState, kNowMs);
}

const kSwapRecord = {
    requesterScheduleId: 101,
    requesterUserId: 42,
    targetScheduleId: 102,
    targetUserId: 99,
};

describe('ShiftSwapStore.isPendingSwapActive', () => {
    it('returns true for a valid non-overlapping pending swap', () => {
        expect(buildStore().isPendingSwapActive(kSwapRecord)).toBe(true);
    });

    it('returns false when the requester now has an assignment overlapping the target shift', () => {
        const store = buildStore([
            mkAssignment(201, 1, 42, '2026-06-06T12:00:00Z', '2026-06-06T14:00:00Z'),
        ]);
        expect(store.isPendingSwapActive(kSwapRecord)).toBe(false);
    });

    it('returns false when the target now has an assignment overlapping the requester shift', () => {
        const store = buildStore([
            mkAssignment(202, 2, 99, '2026-06-05T15:00:00Z', '2026-06-05T17:00:00Z'),
        ]);
        expect(store.isPendingSwapActive(kSwapRecord)).toBe(false);
    });

    it('allows back-to-back assignments immediately adjacent to the swapped-in shift', () => {
        const store = buildStore([
            mkAssignment(203, 1, 42, '2026-06-06T13:00:00Z', '2026-06-06T15:00:00Z'),
            mkAssignment(204, 2, 99, '2026-06-05T12:30:00Z', '2026-06-05T14:00:00Z'),
        ]);
        expect(store.isPendingSwapActive(kSwapRecord)).toBe(true);
    });
});
