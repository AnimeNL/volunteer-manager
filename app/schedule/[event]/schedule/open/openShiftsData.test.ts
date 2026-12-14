// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment } from '@lib/event';
import { findClashingAssignment } from './openShiftsData';

const kAssignments: EventShiftAssignment[] = [
    {
        id: 1,
        shiftId: 10,
        userId: 42,
        teamId: 1,
        startMs: 14_000,
        endMs: 16_000,
    },
    {
        id: 2,
        shiftId: 11,
        userId: 42,
        teamId: 1,
        startMs: 18_000,
        endMs: 20_000,
    },
];

describe('findClashingAssignment', () => {
    it('detects overlapping intervals and ignores adjacent back-to-back shifts', () => {
        // Adjacent before: [12_000, 14_000) touches 14_000 without overlapping.
        expect(findClashingAssignment({ startMs: 12_000, endMs: 14_000 }, kAssignments))
            .toBeUndefined();

        // Adjacent after: [16_000, 18_000) fits cleanly between both shifts.
        expect(findClashingAssignment({ startMs: 16_000, endMs: 18_000 }, kAssignments))
            .toBeUndefined();

        // Partial overlap at the end of shift 1.
        expect(findClashingAssignment({ startMs: 15_000, endMs: 17_000 }, kAssignments)?.id)
            .toBe(1);

        // Fully contained within shift 2.
        expect(findClashingAssignment({ startMs: 18_500, endMs: 19_500 }, kAssignments)?.id)
            .toBe(2);

        // Non-overlapping after all shifts.
        expect(findClashingAssignment({ startMs: 20_500, endMs: 22_000 }, kAssignments))
            .toBeUndefined();
    });
});
