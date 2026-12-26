// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { zdt } from '@lib/test/eventState';
import { formatTimeRange, getLogicalDate, getTimeslotTiming } from './programTime';

describe('programTime', () => {
    it('applies 04:00 logical-day rollover across normal and DST transition days', () => {
        expect(getLogicalDate(zdt('2026-06-06T03:59:00+02:00')).toString()).toBe('2026-06-05');
        expect(getLogicalDate(zdt('2026-06-06T04:00:00+02:00')).toString()).toBe('2026-06-06');
        expect(getLogicalDate(zdt('2026-03-29T04:00:00+02:00')).toString()).toBe('2026-03-29');
        expect(getLogicalDate(zdt('2026-10-25T03:00:00+01:00')).toString()).toBe('2026-10-24');
        expect(formatTimeRange(
            zdt('2026-06-07T02:15:00+02:00'), zdt('2026-06-07T03:00:00+02:00'),
            { includeDay: true })).toBe('Saturday night, 02:15–03:00');
        expect(formatTimeRange(
            zdt('2026-06-06T17:30:00+02:00'), zdt('2026-06-06T19:00:00+02:00'),
            { includeDay: true })).toBe('Saturday, 17:30–19:00');
        expect(formatTimeRange(
            zdt('2026-06-07T02:15:00+02:00'), zdt('2026-06-07T03:00:00+02:00'),
            { includeDay: true, shortDay: true })).toBe('Sat night, 02:15–03:00');
        expect(formatTimeRange(
            zdt('2026-06-06T17:30:00+02:00'), zdt('2026-06-06T19:00:00+02:00'),
            { includeDay: true, shortDay: true })).toBe('Sat, 17:30–19:00');
    });

    it('computes timeslot state, progress, and zero-duration boundaries without NaN', () => {
        const startMs = 1_000_000;
        const endMs = 1_001_000;

        expect(getTimeslotTiming(startMs, endMs, startMs - 1))
            .toEqual({ isActive: false, isPast: false, progress: undefined, state: 'default' });
        expect(getTimeslotTiming(startMs, endMs, startMs))
            .toEqual({ isActive: true, isPast: false, progress: 0, state: 'active' });
        expect(getTimeslotTiming(startMs, endMs, startMs + 500))
            .toEqual({ isActive: true, isPast: false, progress: 50, state: 'active' });
        expect(getTimeslotTiming(startMs, endMs, endMs - 1))
            .toEqual({ isActive: true, isPast: false, progress: 100, state: 'active' });
        expect(getTimeslotTiming(startMs, endMs, endMs))
            .toEqual({ isActive: false, isPast: true, progress: undefined, state: 'past' });
        expect(getTimeslotTiming(startMs, startMs, startMs - 1))
            .toEqual({ isActive: false, isPast: false, progress: undefined, state: 'default' });
        expect(getTimeslotTiming(startMs, startMs, startMs))
            .toEqual({ isActive: false, isPast: true, progress: undefined, state: 'past' });
    });
});
