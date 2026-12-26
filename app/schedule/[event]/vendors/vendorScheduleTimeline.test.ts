// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { VendorScheduleMember, VendorScheduleShift } from './VendorSchedule';
import { buildVendorScheduleTimeline } from './vendorScheduleTimeline';
import { zdt } from '@lib/test/eventState';

const kTimeZone = 'Europe/Amsterdam';

function makeEvent(startIso: string, endIso: string) {
    return {
        endTime: zdt(endIso),
        startTime: zdt(startIso),
        timeZone: kTimeZone,
    };
}

function makeMember(id: number, firstName: string, lastName: string): VendorScheduleMember {
    return { firstName, id, name: `${firstName} ${lastName}` };
}

function makeShift(
    id: string, vendorId: number, startIso: string, endIso: string): VendorScheduleShift
{
    return {
        end: zdt(endIso).toInstant().toString(),
        id,
        start: zdt(startIso).toInstant().toString(),
        vendorId,
    };
}

describe('vendorScheduleTimeline', () => {
    it('keeps post-midnight shifts intact on the same logical festival day', () => {
        const event = makeEvent('2026-07-18T08:00:00+02:00', '2026-07-19T19:00:00+02:00');
        const vendors = [
            makeMember(1, 'Fleur', 'Meijer'),
            makeMember(2, 'Gert', 'Hendriks'),
        ];
        const shifts = [
            makeShift('s1', 1, '2026-07-18T19:30:00+02:00', '2026-07-19T03:00:00+02:00'),
            makeShift('s2', 2, '2026-07-19T01:00:00+02:00', '2026-07-19T03:00:00+02:00'),
        ];

        const timeline = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-18T21:00:00+02:00'));

        expect(timeline.days.map(day => day.id)).toEqual([ '2026-07-18', '2026-07-19' ]);

        const saturday = timeline.days[0];
        expect(saturday.coverageLabel).toBe('19:30–03:00');
        expect(saturday.rows.map(row => row.hoursLabel)).toEqual([
            '19:30–03:00',
            '01:00–03:00',
        ]);
        expect(timeline.days[1].rows).toEqual([ /* none */ ]);
    });

    it('applies the 04:00 logical-day rollover and clamps initialDayId to the event range', () => {
        const event = makeEvent('2026-07-18T08:00:00+02:00', '2026-07-19T19:00:00+02:00');
        const vendors = [ makeMember(1, 'Anna', 'de Vries') ];
        const shifts = [
            makeShift('s1', 1, '2026-07-18T08:00:00+02:00', '2026-07-18T16:00:00+02:00'),
        ];

        const lateNight = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-19T02:30:00+02:00'));
        expect(lateNight.initialDayId).toBe('2026-07-18');
        expect(lateNight.days[0].isToday).toBe(true);

        const afterRollover = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-19T04:00:00+02:00'));
        expect(afterRollover.initialDayId).toBe('2026-07-19');
        expect(afterRollover.days[1].isToday).toBe(true);

        const beforeEvent = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-15T12:00:00+02:00'));
        expect(beforeEvent.initialDayId).toBe('2026-07-18');

        const afterEvent = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-22T12:00:00+02:00'));
        expect(afterEvent.initialDayId).toBe('2026-07-19');
    });

    it('trims axis bounds, avoids cramped trailing ticks, and groups split shifts', () => {
        const event = makeEvent('2026-07-18T08:00:00+02:00', '2026-07-19T19:00:00+02:00');
        const vendors = [ makeMember(1, 'Hannah', 'Mulder') ];
        const shifts = [
            makeShift('sat-1', 1, '2026-07-18T08:00:00+02:00', '2026-07-18T14:00:00+02:00'),
            makeShift('sat-2', 1, '2026-07-18T20:00:00+02:00', '2026-07-19T03:00:00+02:00'),
            makeShift('sun-1', 1, '2026-07-19T08:00:00+02:00', '2026-07-19T18:00:00+02:00'),
        ];

        const timeline = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-18T15:00:00+02:00'));

        const saturday = timeline.days[0];
        expect(saturday.ticks.map(tick => tick.label)).toEqual([
            '08:00', '12:00', '16:00', '20:00', '00:00', '03:00',
        ]);
        expect(saturday.rows).toHaveLength(1);
        expect(saturday.rows[0].hoursLabel).toBe('08:00–14:00 · 20:00–03:00');
        expect(saturday.rows[0].shifts).toHaveLength(2);
        expect(saturday.rows[0].shifts[0].leftPercent).toBe(0);
        expect(saturday.rows[0].shifts[1].leftPercent).toBeCloseTo((12 / 19) * 100, 1);

        // 10-hour span uses a 3h step (08, 11, 14, 17); 17:00 is replaced by 18:00 to avoid crowding.
        const sunday = timeline.days[1];
        expect(sunday.ticks.map(tick => tick.label)).toEqual([ '08:00', '11:00', '14:00', '18:00' ]);
    });

    it('sorts active staff first, places nowMarker, and excludes back-to-back handovers', () => {
        const event = makeEvent('2026-07-18T08:00:00+02:00', '2026-07-18T23:59:00+02:00');
        const vendors = [
            makeMember(1, 'Anna', 'de Vries'),
            makeMember(2, 'Bram', 'Bakker'),
            makeMember(3, 'Eva', 'Smit'),
        ];
        const shifts = [
            makeShift('s1', 1, '2026-07-18T08:00:00+02:00', '2026-07-18T16:00:00+02:00'),
            makeShift('s2', 2, '2026-07-18T12:00:00+02:00', '2026-07-18T20:00:00+02:00'),
            makeShift('s3', 3, '2026-07-18T16:00:00+02:00', '2026-07-18T22:00:00+02:00'),
        ];

        const timeline = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-18T17:00:00+02:00'));

        const day = timeline.days[0];
        expect(day.activeCount).toBe(2);
        expect(day.nowMarker).toEqual({
            label: '17:00',
            percent: expect.closeTo((9 / 14) * 100, 1),
        });
        expect(day.rows.map(row => row.firstName)).toEqual([ 'Bram', 'Eva', 'Anna' ]);
        expect(day.rows[0].shifts[0].state).toBe('active');
        expect(day.rows[2].shifts[0].state).toBe('past');

        // Anna (08:00–16:00) and Eva (16:00–22:00) hand over back-to-back and must not overlap.
        const anna = day.rows.find(row => row.firstName === 'Anna')!;
        const eva = day.rows.find(row => row.firstName === 'Eva')!;
        const bram = day.rows.find(row => row.firstName === 'Bram')!;
        expect(anna.overlapFirstNames).toEqual([ 'Bram' ]);
        expect(eva.overlapFirstNames).toEqual([ 'Bram' ]);
        expect(bram.overlapFirstNames).toEqual([ 'Anna', 'Eva' ]);

        const outsideWindow = buildVendorScheduleTimeline(
            event, vendors, shifts, zdt('2026-07-18T23:00:00+02:00'));
        expect(outsideWindow.days[0].nowMarker).toBeUndefined();
    });

    it('keeps axis ticks on exact whole hours across Europe/Amsterdam DST transitions', () => {
        const springEvent = makeEvent('2026-03-28T20:00:00+01:00', '2026-03-29T03:00:00+02:00');
        const springVendors = [ makeMember(1, 'Anna', 'de Vries') ];
        const springShifts = [
            makeShift('sp1', 1, '2026-03-28T20:00:00+01:00', '2026-03-29T03:00:00+02:00'),
        ];

        const spring = buildVendorScheduleTimeline(
            springEvent, springVendors, springShifts, zdt('2026-03-28T22:00:00+01:00'));
        expect(spring.days[0].ticks.map(tick => tick.label)).toEqual([
            '20:00', '22:00', '00:00', '03:00',
        ]);

        const fallEvent = makeEvent('2026-10-24T20:00:00+02:00', '2026-10-25T03:00:00+01:00');
        const fallShifts = [
            makeShift('fa1', 1, '2026-10-24T20:00:00+02:00', '2026-10-25T03:00:00+01:00'),
        ];

        const fall = buildVendorScheduleTimeline(
            fallEvent, springVendors, fallShifts, zdt('2026-10-24T22:00:00+02:00'));
        expect(fall.days[0].ticks.map(tick => tick.label)).toEqual([
            '20:00', '22:00', '00:00', '02:00', '03:00',
        ]);
    });
});
