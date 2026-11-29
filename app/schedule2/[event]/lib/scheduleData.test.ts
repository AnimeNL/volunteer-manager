// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { computeNavigationShiftStatus, kUpcomingShiftWindowMs } from './scheduleData';

describe('computeNavigationShiftStatus', () => {
    const kNow = Date.UTC(2027, 5, 11, 12, 0, 0);
    const kMinute = 60 * 1000;
    const allowAll = () => true;

    it('returns undefined when there are no assignments or only past assignments', () => {
        expect(computeNavigationShiftStatus([], allowAll, kNow)).toBeUndefined();
        expect(computeNavigationShiftStatus([
            { id: 1, startMs: kNow - 120 * kMinute, endMs: kNow - 60 * kMinute },
            { id: 2, startMs: kNow - 60 * kMinute, endMs: kNow },
        ], allowAll, kNow)).toBeUndefined();
    });

    it('returns active for a shift currently in progress, including exact start boundary', () => {
        expect(computeNavigationShiftStatus([
            { id: 1, startMs: kNow - 15 * kMinute, endMs: kNow + 45 * kMinute },
        ], allowAll, kNow)).toBe('active');

        expect(computeNavigationShiftStatus([
            { id: 2, startMs: kNow, endMs: kNow + 60 * kMinute },
        ], allowAll, kNow)).toBe('active');
    });

    it('returns upcoming for a shift starting within 30 minutes, including exact boundary', () => {
        expect(computeNavigationShiftStatus([
            { id: 1, startMs: kNow + 14 * kMinute, endMs: kNow + 74 * kMinute },
        ], allowAll, kNow)).toBe('upcoming');

        expect(computeNavigationShiftStatus([
            { id: 2, startMs: kNow + kUpcomingShiftWindowMs, endMs: kNow + 90 * kMinute },
        ], allowAll, kNow)).toBe('upcoming');
    });

    it('returns undefined when the next shift starts more than 30 minutes away', () => {
        expect(computeNavigationShiftStatus([
            { id: 1, startMs: kNow + kUpcomingShiftWindowMs + 1, endMs: kNow + 90 * kMinute },
        ], allowAll, kNow)).toBeUndefined();
    });

    it('prefers active over an overlapping or back-to-back upcoming shift', () => {
        expect(computeNavigationShiftStatus([
            { id: 1, startMs: kNow - 30 * kMinute, endMs: kNow + 15 * kMinute },
            { id: 2, startMs: kNow + 15 * kMinute, endMs: kNow + 75 * kMinute },
        ], allowAll, kNow)).toBe('active');
    });

    it('ignores assignments that the viewer cannot see', () => {
        const assignments = [
            { id: 1, startMs: kNow - 10 * kMinute, endMs: kNow + 50 * kMinute },
            { id: 2, startMs: kNow + 20 * kMinute, endMs: kNow + 80 * kMinute },
        ];

        expect(computeNavigationShiftStatus(assignments, id => id === 2, kNow)).toBe('upcoming');
        expect(computeNavigationShiftStatus(assignments, () => false, kNow)).toBeUndefined();
    });
});
