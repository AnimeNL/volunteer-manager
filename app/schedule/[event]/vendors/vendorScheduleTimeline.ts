// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { VendorScheduleMember, VendorScheduleShift } from './VendorSchedule';
import { formatDate } from '@lib/Temporal';
import { getLogicalDate, getTimeslotTiming, toEventTime } from '../lib/programTime';

/**
 * Duration of one clock hour in milliseconds.
 */
const kHourMs = 60 * 60 * 1000;

/**
 * Wall-clock boundary at which each logical festival day begins and ends.
 */
const kLogicalDayStartTime = '04:00';

/**
 * Minimum time-axis span, in hours, so short single-shift days remain legible.
 */
const kMinimumAxisHours = 4;

/**
 * Minimum rendered bar width, as a percentage of the day axis, so brief shifts stay visible.
 */
const kMinimumShiftWidthPercent = 2.5;

/**
 * Parsed shift timestamp pair in epoch milliseconds.
 */
interface ParsedVendorShift {
    /**
     * Exclusive shift end timestamp in epoch milliseconds.
     */
    endMs: number;

    /**
     * Stable identifier carried through from `VendorScheduleShift`.
     */
    id: string;

    /**
     * Inclusive shift start timestamp in epoch milliseconds.
     */
    startMs: number;

    /**
     * Identifier of the assigned vendor team member.
     */
    vendorId: number;
}

/**
 * Single axis label and horizontal guide position along a logical day timeline.
 */
interface VendorTimelineTick {
    /**
     * Formatted `HH:mm` clock label in the event timezone.
     */
    label: string;

    /**
     * Horizontal position along the day axis from `0` to `100`.
     */
    percent: number;
}

/**
 * Single shift capsule rendered inside a vendor’s swimlane track.
 */
interface VendorTimelineShift {
    /**
     * Formatted `HH:mm` end time in the event timezone.
     */
    endLabel: string;

    /**
     * Stable identifier for React list reconciliation.
     */
    id: string;

    /**
     * Left offset along the day axis as a percentage (`0` to `100`).
     */
    leftPercent: number;

    /**
     * Formatted `HH:mm` start time in the event timezone.
     */
    startLabel: string;

    /**
     * Live display state relative to the current evaluation timestamp.
     */
    state: 'active' | 'default' | 'past';

    /**
     * Rendered bar width as a percentage of the day axis.
     */
    widthPercent: number;
}

/**
 * Single vendor row displayed inside a day’s swimlane timeline.
 */
interface VendorTimelineRow {
    /**
     * First name used for compact overlap summaries.
     */
    firstName: string;

    /**
     * Tabular summary of all shifts on this logical day (split shifts joined with ` · `).
     */
    hoursLabel: string;

    /**
     * Whether this vendor has a shift currently in progress on this day.
     */
    isActive: boolean;

    /**
     * Full display name shown on the swimlane row.
     */
    name: string;

    /**
     * Alphabetically sorted first names of other vendors whose shifts strictly overlap this row.
     */
    overlapFirstNames: string[];

    /**
     * Chronologically sorted shifts placed on this vendor’s track.
     */
    shifts: VendorTimelineShift[];

    /**
     * Identifier of the vendor team member.
     */
    vendorId: number;
}

/**
 * Current-time vertical marker positioned along a day’s axis.
 */
interface VendorTimelineNowMarker {
    /**
     * Formatted `HH:mm` label for the current event time.
     */
    label: string;

    /**
     * Horizontal position along the day axis from `0` to `100`.
     */
    percent: number;
}

/**
 * Serialisable swimlane timeline data for a single logical festival day.
 */
interface VendorScheduleTimelineDay {
    /**
     * Number of distinct vendors currently on site on this day.
     */
    activeCount: number;

    /**
     * Total coverage range across all scheduled shifts on this day (e.g. `08:00–03:00`).
     */
    coverageLabel?: string;

    /**
     * Full human-readable day label (e.g. `Saturday, July 18`).
     */
    fullLabel: string;

    /**
     * Canonical `YYYY-MM-DD` identifier for the logical festival day.
     */
    id: string;

    /**
     * Whether this logical day matches the current event timestamp.
     */
    isToday: boolean;

    /**
     * Vertical current-time indicator when `isToday` and the current time lies within axis bounds.
     */
    nowMarker?: VendorTimelineNowMarker;

    /**
     * Ordered vendor swimlane rows scheduled on this logical day.
     */
    rows: VendorTimelineRow[];

    /**
     * Short weekday label suitable for compact mobile tabs (e.g. `Sat`).
     */
    shortLabel: string;

    /**
     * Whole-hour axis tick marks ordered from left (`0%`) to right (`100%`).
     */
    ticks: VendorTimelineTick[];

    /**
     * Full weekday label suitable for desktop tabs (e.g. `Saturday`).
     */
    weekdayLabel: string;
}

/**
 * Complete serialisable projection consumed by the vendor swimlane timeline view.
 */
interface VendorScheduleTimeline {
    /**
     * Inclusive ordered logical festival days across the event and shift range.
     */
    days: VendorScheduleTimelineDay[];

    /**
     * Logical day ID initially selected on render (current logical day clamped to `days`).
     */
    initialDayId: string;

    /**
     * Total count of distinct vendors participating in the team schedule.
     */
    totalStaffCount: number;
}

/**
 * Rounds a percentage to two decimal places so serialised RSC payloads remain compact and stable.
 */
function roundPercent(value: number): number {
    return Math.round(value * 100) / 100;
}

/**
 * Truncates a `Temporal.ZonedDateTime` down to the start of its wall-clock hour.
 */
function floorToHour(time: Temporal.ZonedDateTime): Temporal.ZonedDateTime {
    return time.with({ minute: 0, second: 0, millisecond: 0, microsecond: 0, nanosecond: 0 });
}

/**
 * Rounds a `Temporal.ZonedDateTime` up to the next whole hour when it is not already on the hour.
 */
function ceilToHour(time: Temporal.ZonedDateTime): Temporal.ZonedDateTime {
    const isExactHour = time.minute === 0 && time.second === 0 && time.millisecond === 0 &&
        time.microsecond === 0 && time.nanosecond === 0;
    return isExactHour ? time : floorToHour(time).add({ hours: 1 });
}

/**
 * Parses ISO instant shift strings into valid epoch millisecond pairs (`endMs > startMs`).
 */
function parseShifts(shifts: readonly VendorScheduleShift[]): ParsedVendorShift[] {
    const parsed: ParsedVendorShift[] = [];
    for (let index = 0; index < shifts.length; ++index) {
        const shift = shifts[index];
        const startMs = Temporal.Instant.from(shift.start).epochMilliseconds;
        const endMs = Temporal.Instant.from(shift.end).epochMilliseconds;
        if (endMs <= startMs)
            continue;

        parsed.push({ endMs, id: shift.id, startMs, vendorId: shift.vendorId });
    }

    return parsed;
}

/**
 * Resolves the inclusive logical festival date range spanned by `event` and `shifts`.
 */
function resolveLogicalDateRange(
    event: Pick<CachedEvent, 'endTime' | 'startTime' | 'timeZone'>,
    shifts: readonly ParsedVendorShift[]): { maxDate: Temporal.PlainDate; minDate: Temporal.PlainDate }
{
    const { timeZone } = event;

    let minDate = getLogicalDate(event.startTime.withTimeZone(timeZone));
    const eventEndMs = event.endTime.epochMilliseconds > event.startTime.epochMilliseconds
        ? event.endTime.epochMilliseconds - 1
        : event.endTime.epochMilliseconds;
    let maxDate = getLogicalDate(toEventTime(eventEndMs, timeZone));

    for (let index = 0; index < shifts.length; ++index) {
        const shift = shifts[index];
        const startDate = getLogicalDate(toEventTime(shift.startMs, timeZone));
        const endDate = getLogicalDate(toEventTime(shift.endMs - 1, timeZone));

        if (Temporal.PlainDate.compare(startDate, minDate) < 0)
            minDate = startDate;
        if (Temporal.PlainDate.compare(endDate, maxDate) > 0)
            maxDate = endDate;
    }

    return { maxDate, minDate };
}

/**
 * Clamps `candidate` into the inclusive `[minDate, maxDate]` logical date interval.
 */
function clampLogicalDate(
    candidate: Temporal.PlainDate,
    minDate: Temporal.PlainDate,
    maxDate: Temporal.PlainDate): Temporal.PlainDate
{
    if (Temporal.PlainDate.compare(candidate, minDate) <= 0)
        return minDate;
    if (Temporal.PlainDate.compare(candidate, maxDate) >= 0)
        return maxDate;

    return candidate;
}

/**
 * Computes trimmed whole-hour axis bounds within `[dayStart, dayEnd]`, enforcing a minimum span.
 */
function resolveAxisBounds(
    dayStart: Temporal.ZonedDateTime,
    dayEnd: Temporal.ZonedDateTime,
    minStartMs: number,
    maxEndMs: number,
    timeZone: string): { axisEnd: Temporal.ZonedDateTime; axisStart: Temporal.ZonedDateTime }
{
    const dayStartMs = dayStart.epochMilliseconds;
    const dayEndMs = dayEnd.epochMilliseconds;

    const rawStart = floorToHour(toEventTime(minStartMs, timeZone));
    let axisStart = rawStart.epochMilliseconds < dayStartMs ? dayStart : rawStart;

    const rawEnd = ceilToHour(toEventTime(maxEndMs, timeZone));
    let axisEnd = rawEnd.epochMilliseconds > dayEndMs ? dayEnd : rawEnd;

    const minSpanMs = kMinimumAxisHours * kHourMs;
    if (axisEnd.epochMilliseconds - axisStart.epochMilliseconds < minSpanMs) {
        const extendedEnd = axisStart.add({ hours: kMinimumAxisHours });
        axisEnd = extendedEnd.epochMilliseconds > dayEndMs ? dayEnd : extendedEnd;
    }

    if (axisEnd.epochMilliseconds - axisStart.epochMilliseconds < minSpanMs) {
        const shiftedStart = axisEnd.subtract({ hours: kMinimumAxisHours });
        axisStart = shiftedStart.epochMilliseconds < dayStartMs ? dayStart : shiftedStart;
    }

    return { axisEnd, axisStart };
}

/**
 * Builds evenly spaced DST-safe axis ticks from `axisStart` to `axisEnd`, replacing a crowded
 * penultimate tick when it sits less than half a step from the end label.
 */
function buildAxisTicks(
    axisStart: Temporal.ZonedDateTime,
    axisEnd: Temporal.ZonedDateTime): VendorTimelineTick[]
{
    const startMs = axisStart.epochMilliseconds;
    const endMs = axisEnd.epochMilliseconds;
    const spanMs = endMs - startMs;
    const spanHours = spanMs / kHourMs;
    const stepHours = spanHours <= 8 ? 2 : (spanHours <= 14 ? 3 : 4);

    const entries: { ms: number; tick: VendorTimelineTick }[] = [];
    for (
        let cursor = axisStart;
        cursor.epochMilliseconds < endMs;
        cursor = cursor.add({ hours: stepHours })
    ) {
        const cursorMs = cursor.epochMilliseconds;
        entries.push({
            ms: cursorMs,
            tick: {
                label: formatDate(cursor, 'HH:mm'),
                percent: roundPercent(((cursorMs - startMs) / spanMs) * 100),
            },
        });
    }

    const endTick: VendorTimelineTick = {
        label: formatDate(axisEnd, 'HH:mm'),
        percent: 100,
    };

    const lastEntry = entries[entries.length - 1];
    if (entries.length > 1 && lastEntry && endMs - lastEntry.ms < stepHours * 0.5 * kHourMs)
        entries[entries.length - 1] = { ms: endMs, tick: endTick };
    else
        entries.push({ ms: endMs, tick: endTick });

    return entries.map(entry => entry.tick);
}

/**
 * Returns whether two half-open intervals `[lhs.startMs, lhs.endMs)` and `[rhs.startMs, rhs.endMs)`
 * strictly overlap (adjacent handovers return `false`).
 */
function shiftsStrictlyOverlap(lhs: ParsedVendorShift, rhs: ParsedVendorShift): boolean {
    return lhs.startMs < rhs.endMs && rhs.startMs < lhs.endMs;
}

/**
 * Returns alphabetically sorted first names of all other vendors whose shifts strictly overlap
 * `targetShifts`.
 */
function computeOverlapFirstNames(
    vendorId: number,
    targetShifts: readonly ParsedVendorShift[],
    shiftsByVendor: Map<number, ParsedVendorShift[]>,
    vendorMap: Map<number, VendorScheduleMember>): string[]
{
    const names: string[] = [];
    for (const [ otherId, otherShifts ] of shiftsByVendor) {
        if (otherId === vendorId)
            continue;

        const member = vendorMap.get(otherId);
        if (!member)
            continue;

        const overlaps = targetShifts.some(
            target => otherShifts.some(other => shiftsStrictlyOverlap(target, other)));
        if (overlaps)
            names.push(member.firstName);
    }

    return names.sort((lhs, rhs) => lhs.localeCompare(rhs));
}

/**
 * Projects a single logical festival day into trimmed axis bounds, sorted swimlane rows, and an
 * optional current-time marker.
 */
function buildTimelineDay(
    date: Temporal.PlainDate,
    parsedShifts: readonly ParsedVendorShift[],
    vendorMap: Map<number, VendorScheduleMember>,
    currentTime: Temporal.ZonedDateTime,
    isToday: boolean,
    timeZone: string): VendorScheduleTimelineDay
{
    const dayStart = date.toZonedDateTime({ timeZone, plainTime: kLogicalDayStartTime });
    const dayEnd = date.add({ days: 1 })
        .toZonedDateTime({ timeZone, plainTime: kLogicalDayStartTime });
    const dayStartMs = dayStart.epochMilliseconds;
    const dayEndMs = dayEnd.epochMilliseconds;

    const clippedByVendor = new Map<number, ParsedVendorShift[]>();
    let minStartMs = Number.POSITIVE_INFINITY;
    let maxEndMs = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < parsedShifts.length; ++index) {
        const shift = parsedShifts[index];
        if (!vendorMap.has(shift.vendorId))
            continue;
        if (shift.endMs <= dayStartMs || shift.startMs >= dayEndMs)
            continue;

        const startMs = Math.max(shift.startMs, dayStartMs);
        const endMs = Math.min(shift.endMs, dayEndMs);
        if (endMs <= startMs)
            continue;

        minStartMs = Math.min(minStartMs, startMs);
        maxEndMs = Math.max(maxEndMs, endMs);

        let vendorShifts = clippedByVendor.get(shift.vendorId);
        if (!vendorShifts) {
            vendorShifts = [];
            clippedByVendor.set(shift.vendorId, vendorShifts);
        }

        vendorShifts.push({ endMs, id: shift.id, startMs, vendorId: shift.vendorId });
    }

    const baseDay = {
        fullLabel: formatDate(date, 'dddd, MMMM D'),
        id: date.toString(),
        isToday,
        shortLabel: formatDate(date, 'ddd'),
        weekdayLabel: formatDate(date, 'dddd'),
    };

    if (!clippedByVendor.size) {
        return {
            ...baseDay,
            activeCount: 0,
            rows: [ /* none */ ],
            ticks: [ /* none */ ],
        };
    }

    const { axisEnd, axisStart } = resolveAxisBounds(
        dayStart, dayEnd, minStartMs, maxEndMs, timeZone);
    const axisStartMs = axisStart.epochMilliseconds;
    const axisEndMs = axisEnd.epochMilliseconds;
    const spanMs = axisEndMs - axisStartMs;
    const nowMs = currentTime.epochMilliseconds;

    const coverageLabel =
        `${formatDate(toEventTime(minStartMs, timeZone), 'HH:mm')}–` +
        `${formatDate(toEventTime(maxEndMs, timeZone), 'HH:mm')}`;

    const sortableRows: { earliestStartMs: number; row: VendorTimelineRow }[] = [];
    for (const [ vendorId, vendorShifts ] of clippedByVendor) {
        const member = vendorMap.get(vendorId);
        if (!member)
            continue;

        vendorShifts.sort((lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs);

        const projectedShifts: VendorTimelineShift[] = vendorShifts.map(shift => {
            const leftPercent = roundPercent(((shift.startMs - axisStartMs) / spanMs) * 100);
            const rawWidthPercent = ((shift.endMs - shift.startMs) / spanMs) * 100;
            const widthPercent = roundPercent(
                Math.min(100 - leftPercent, Math.max(kMinimumShiftWidthPercent, rawWidthPercent)));
            const startLabel = formatDate(toEventTime(shift.startMs, timeZone), 'HH:mm');
            const endLabel = formatDate(toEventTime(shift.endMs, timeZone), 'HH:mm');
            const { state } = getTimeslotTiming(shift.startMs, shift.endMs, nowMs);

            return { endLabel, id: shift.id, leftPercent, startLabel, state, widthPercent };
        });

        const isActive = projectedShifts.some(shift => shift.state === 'active');
        const hoursLabel = projectedShifts
            .map(shift => `${shift.startLabel}–${shift.endLabel}`)
            .join(' · ');

        sortableRows.push({
            earliestStartMs: vendorShifts[0].startMs,
            row: {
                firstName: member.firstName,
                hoursLabel,
                isActive,
                name: member.name,
                overlapFirstNames: computeOverlapFirstNames(
                    vendorId, vendorShifts, clippedByVendor, vendorMap),
                shifts: projectedShifts,
                vendorId,
            },
        });
    }

    sortableRows.sort((lhs, rhs) => {
        if (isToday && lhs.row.isActive !== rhs.row.isActive)
            return Number(rhs.row.isActive) - Number(lhs.row.isActive);

        return lhs.earliestStartMs - rhs.earliestStartMs ||
            lhs.row.name.localeCompare(rhs.row.name);
    });

    const rows = sortableRows.map(entry => entry.row);
    const activeCount = rows.filter(row => row.isActive).length;
    const nowMarker: VendorTimelineNowMarker | undefined =
        isToday && nowMs >= axisStartMs && nowMs <= axisEndMs
            ? {
                label: formatDate(currentTime.withTimeZone(timeZone), 'HH:mm'),
                percent: roundPercent(((nowMs - axisStartMs) / spanMs) * 100),
            }
            : undefined;

    return {
        ...baseDay,
        activeCount,
        coverageLabel,
        nowMarker,
        rows,
        ticks: buildAxisTicks(axisStart, axisEnd),
    };
}

/**
 * Builds serialisable logical-day swimlane timeline data (`04:00` rollover) for a vendor team,
 * trimming each day’s axis around its scheduled shifts while keeping late-night shifts intact.
 */
export function buildVendorScheduleTimeline(
    event: Pick<CachedEvent, 'endTime' | 'startTime' | 'timeZone'>,
    vendors: readonly VendorScheduleMember[],
    shifts: readonly VendorScheduleShift[],
    currentTime: Temporal.ZonedDateTime): VendorScheduleTimeline
{
    const { timeZone } = event;
    const parsedShifts = parseShifts(shifts);
    const { maxDate, minDate } = resolveLogicalDateRange(event, parsedShifts);
    const currentLogicalDate = getLogicalDate(currentTime.withTimeZone(timeZone));
    const initialDayId = clampLogicalDate(currentLogicalDate, minDate, maxDate).toString();

    const vendorMap = new Map<number, VendorScheduleMember>();
    for (let index = 0; index < vendors.length; ++index)
        vendorMap.set(vendors[index].id, vendors[index]);

    const days: VendorScheduleTimelineDay[] = [];
    for (
        let date = minDate;
        Temporal.PlainDate.compare(date, maxDate) <= 0;
        date = date.add({ days: 1 })
    ) {
        const isToday = Temporal.PlainDate.compare(date, currentLogicalDate) === 0;
        days.push(buildTimelineDay(date, parsedShifts, vendorMap, currentTime, isToday, timeZone));
    }

    return {
        days,
        initialDayId,
        totalStaffCount: vendors.length,
    };
}
