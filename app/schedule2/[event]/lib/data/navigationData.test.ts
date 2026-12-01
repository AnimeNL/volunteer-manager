// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { computeNavigationShiftStatus, kUpcomingShiftWindowMs } from './navigationData';

describe('computeNavigationShiftStatus', () => {
    const kNow = Date.UTC(2027, 5, 11, 12, 0, 0);
    const kMinute = 60 * 1000;

    it('returns undefined when there are no assignments or only past assignments', () => {
        expect(computeNavigationShiftStatus([], kNow)).toBeUndefined();
        expect(computeNavigationShiftStatus([
            { startMs: kNow - 120 * kMinute, endMs: kNow - 60 * kMinute },
            { startMs: kNow - 60 * kMinute, endMs: kNow },
        ], kNow)).toBeUndefined();
    });

    it('returns active for a shift currently in progress, including exact start boundary', () => {
        expect(computeNavigationShiftStatus([
            { startMs: kNow - 15 * kMinute, endMs: kNow + 45 * kMinute },
        ], kNow)).toBe('active');

        expect(computeNavigationShiftStatus([
            { startMs: kNow, endMs: kNow + 60 * kMinute },
        ], kNow)).toBe('active');
    });

    it('returns upcoming for a shift starting within 30 minutes, including exact boundary', () => {
        expect(computeNavigationShiftStatus([
            { startMs: kNow + 14 * kMinute, endMs: kNow + 74 * kMinute },
        ], kNow)).toBe('upcoming');

        expect(computeNavigationShiftStatus([
            { startMs: kNow + kUpcomingShiftWindowMs, endMs: kNow + 90 * kMinute },
        ], kNow)).toBe('upcoming');
    });

    it('returns undefined when the next shift starts more than 30 minutes away', () => {
        expect(computeNavigationShiftStatus([
            { startMs: kNow + kUpcomingShiftWindowMs + 1, endMs: kNow + 90 * kMinute },
        ], kNow)).toBeUndefined();
    });

    it('prefers active over an overlapping or back-to-back upcoming shift', () => {
        expect(computeNavigationShiftStatus([
            { startMs: kNow - 30 * kMinute, endMs: kNow + 15 * kMinute },
            { startMs: kNow + 15 * kMinute, endMs: kNow + 75 * kMinute },
        ], kNow)).toBe('active');
    });
});
