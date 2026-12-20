// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShift, EventState, ScheduleProgram } from '@lib/event';
import { formatDate } from '@lib/Temporal';

/**
 * Hour of the morning at which the logical festival day rolls over.
 */
const kLogicalDayChangeHour = 4;

/**
 * Returns the logical festival date for `time`, treating wall-clock hours before 04:00 as belonging
 * to the previous calendar day regardless of DST transitions.
 */
export function getLogicalDate(time: Temporal.ZonedDateTime): Temporal.PlainDate {
    const date = time.toPlainDate();
    return time.hour < kLogicalDayChangeHour ? date.subtract({ days: 1 }) : date;
}

/**
 * Computes display state and progress percentage for a timeslot spanning `startMs` to `endMs` at
 * `nowMs`.
 */
export function getTimeslotTiming(startMs: number, endMs: number, nowMs: number): {
    isActive: boolean;
    isPast: boolean;
    progress: number | undefined;
    state: 'active' | 'default' | 'past';
} {
    const isPast = endMs <= nowMs;
    const isActive = !isPast && startMs <= nowMs;
    const progress = isActive && endMs > startMs
        ? Math.min(100, Math.max(0, Math.round(((nowMs - startMs) / (endMs - startMs)) * 100)))
        : undefined;
    const state = isPast ? 'past' : (isActive ? 'active' : 'default');

    return { isActive, isPast, progress, state };
}

/**
 * Comparator ordering active and upcoming timeslots before past ones, then by start time, then by
 * end time.
 */
export function compareTimeslots(
    lhs: { endMs: number; isPast: boolean; startMs: number },
    rhs: { endMs: number; isPast: boolean; startMs: number },
): number {
    return Number(lhs.isPast) - Number(rhs.isPast) ||
        lhs.startMs - rhs.startMs ||
        lhs.endMs - rhs.endMs;
}

/**
 * Returns whether `time` falls in the post-midnight portion of a logical festival day (before
 * `kLogicalDayChangeHour`).
 */
export function isAfterMidnight(time: Temporal.ZonedDateTime): boolean {
    return time.hour < kLogicalDayChangeHour;
}

/**
 * Formats a `start`–`end` time range, optionally prefixing `start` with its logical weekday
 * (e.g. "Sat, 17:30–19:00", or "Sat night, 02:15–03:00" when `start` falls after midnight).
 */
export function formatTimeRange(
    start: Temporal.ZonedDateTime,
    end: Temporal.ZonedDateTime,
    options?: { includeDay?: boolean },
): string {
    const clock = `${formatDate(start, 'HH:mm')}–${formatDate(end, 'HH:mm')}`;
    if (!options?.includeDay)
        return clock;

    if (isAfterMidnight(start)) {
        const logicalDay = formatDate(getLogicalDate(start).toZonedDateTime(start.timeZoneId), 'ddd');
        return `${logicalDay} night, ${clock}`;
    }

    return `${formatDate(start, 'ddd')}, ${clock}`;
}

/**
 * Converts an epoch millisecond timestamp to a `Temporal.ZonedDateTime` in `timeZone`.
 */
export function toEventTime(epochMs: number, timeZone: string): Temporal.ZonedDateTime {
    return Temporal.Instant.fromEpochMilliseconds(epochMs).toZonedDateTimeISO(timeZone);
}

/**
 * Converts `epochMs` to `timeZone` and returns both the zoned time and whether it falls on the same
 * logical festival day as `referenceLogicalDate`.
 */
export function resolveTimeWithLogicalDay(
    epochMs: number,
    referenceLogicalDate: Temporal.PlainDate,
    timeZone: string): { sameLogicalDay: boolean; time: Temporal.ZonedDateTime }
{
    const time = toEventTime(epochMs, timeZone);
    return {
        sameLogicalDay: getLogicalDate(time).equals(referenceLogicalDate),
        time,
    };
}

/**
 * Formats a human-readable location label for `shift`, combining area and location names when they
 * differ.
 */
export function formatShiftLocationLabel(
    eventState: EventState,
    shift: EventShift): string | undefined
{
    if (shift.locationId === undefined)
        return undefined;

    const location = eventState.program.getLocation(shift.locationId);
    if (!location)
        return undefined;

    const area = eventState.program.getArea(location.areaId);
    return area && area.name !== location.name
        ? `${area.name} · ${location.name}`
        : location.name;
}

/**
 * Entries grouped under a single logical festival day.
 */
interface GroupedScheduleDay<T> {
    dateKey: string;
    entries: T[];
    isPast: boolean;
    label: string;
    showPastDivider: boolean;
}

/**
 * Groups timestamped entries by logical festival day, sorting active/upcoming days before past
 * days and ordering entries within each day via `compareTimeslots()`.
 */
export function groupEntriesByDay<T extends { endMs: number; isPast: boolean; startMs: number }>(
    entries: readonly T[],
    timeZone: string): GroupedScheduleDay<T>[]
{
    const dayMap = new Map<string, GroupedScheduleDay<T>>();

    for (const entry of entries) {
        const logicalDate = getLogicalDate(toEventTime(entry.startMs, timeZone));
        const dateKey = logicalDate.toString();

        let day = dayMap.get(dateKey);
        if (!day) {
            day = {
                dateKey,
                entries: [],
                isPast: false,
                label: formatDate(logicalDate, 'dddd'),
                showPastDivider: false,
            };
            dayMap.set(dateKey, day);
        }

        day.entries.push(entry);
    }

    const days = [ ...dayMap.values() ];
    for (const day of days) {
        day.entries.sort(compareTimeslots);
        day.isPast = day.entries.every(entry => entry.isPast);
    }

    days.sort((lhs, rhs) =>
        Number(lhs.isPast) - Number(rhs.isPast) || lhs.dateKey.localeCompare(rhs.dateKey));

    for (let i = 1; i < days.length; i++)
        days[i].showPastDivider = days[i].isPast && !days[i - 1].isPast;

    return days;
}

/**
 * Formats a program location label, appending the area name when it differs from the location.
 */
export function formatProgramLocationLabel(program: ScheduleProgram, locationId: number): string {
    const location = program.getLocation(locationId);
    if (!location?.name)
        return '';

    const area = program.getArea(location.areaId);
    return area && area.name !== location.name
        ? `${location.name} · ${area.name}`
        : location.name;
}
