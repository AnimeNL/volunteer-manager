// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { VendorScheduleShift } from './VendorSchedule';
import { formatDate } from '@lib/Temporal';

/**
 * Serializable representation of a single calendar day in the vendor schedule.
 */
export interface VendorScheduleDay {
    /**
     * ISO instant string anchored at midday in the event timezone so `new Date(date)`
     * unambiguously resolves to this calendar day.
     */
    date: string;

    /**
     * Canonical `YYYY-MM-DD` identifier for the calendar day.
     */
    id: string;

    /**
     * Human-readable day label (e.g. `Saturday, July 18`).
     */
    label: string;
}

/**
 * Resolves the inclusive calendar day range spanned by `event` and `shifts` in `event.timeZone`,
 * along with the index of the day matching `currentTime` (clamped to the range).
 */
export function resolveVendorScheduleDays(
    event: Pick<CachedEvent, 'endTime' | 'startTime' | 'timeZone'>,
    shifts: readonly VendorScheduleShift[],
    currentTime: Temporal.ZonedDateTime): { days: VendorScheduleDay[]; initialDayIndex: number }
{
    const { timeZone } = event;

    let minDate = event.startTime.withTimeZone(timeZone).toPlainDate();
    let maxDate = event.endTime.epochMilliseconds > event.startTime.epochMilliseconds
        ? Temporal.Instant.fromEpochMilliseconds(event.endTime.epochMilliseconds - 1)
            .toZonedDateTimeISO(timeZone)
            .toPlainDate()
        : minDate;

    for (const shift of shifts) {
        const shiftStart = Temporal.Instant.from(shift.start);
        const shiftEnd = Temporal.Instant.from(shift.end);

        const startDate = shiftStart.toZonedDateTimeISO(timeZone).toPlainDate();
        const endInstant = shiftEnd.epochMilliseconds > shiftStart.epochMilliseconds
            ? Temporal.Instant.fromEpochMilliseconds(shiftEnd.epochMilliseconds - 1)
            : shiftEnd;
        const endDate = endInstant.toZonedDateTimeISO(timeZone).toPlainDate();

        if (Temporal.PlainDate.compare(startDate, minDate) < 0)
            minDate = startDate;
        if (Temporal.PlainDate.compare(endDate, maxDate) > 0)
            maxDate = endDate;
    }

    const days: VendorScheduleDay[] = [];
    for (
        let date = minDate;
        Temporal.PlainDate.compare(date, maxDate) <= 0;
        date = date.add({ days: 1 })
    ) {
        days.push({
            date: date.toZonedDateTime({ timeZone, plainTime: '12:00' }).toInstant().toString(),
            id: date.toString(),
            label: formatDate(date, 'dddd, MMMM D'),
        });
    }

    const currentDate = currentTime.withTimeZone(timeZone).toPlainDate();
    let initialDayIndex = 0;

    if (Temporal.PlainDate.compare(currentDate, minDate) <= 0) {
        initialDayIndex = 0;
    } else if (Temporal.PlainDate.compare(currentDate, maxDate) >= 0) {
        initialDayIndex = days.length - 1;
    } else {
        const matchedIndex = days.findIndex(day => day.id === currentDate.toString());
        initialDayIndex = matchedIndex >= 0 ? matchedIndex : 0;
    }

    return { days, initialDayIndex };
}
