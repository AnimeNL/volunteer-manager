// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { VendorScheduleMember, VendorScheduleShift } from './VendorSchedule';
import { formatDate } from '@lib/Temporal';
import { getLogicalDate, getTimeslotTiming, toEventTime } from '../lib/programTime';

const kHourMs = 60 * 60 * 1000;
const kLogicalDayStartTime = '04:00';
const kMinimumAxisHours = 4;
const kMinimumShiftWidthPercent = 2.5;

interface ParsedVendorShift {
    endMs: number;
    id: string;
    startMs: number;
    vendorId: number;
}

/**
 * Single axis label and horizontal guide position along a logical day timeline.
 */
export interface VendorTimelineTick {
    label: string;
    percent: number;
}

/**
 * Single shift capsule rendered inside a vendor’s swimlane track.
 */
export interface VendorTimelineShift {
    endLabel: string;
    id: string;
    leftPercent: number;
    startLabel: string;
    state: 'active' | 'default' | 'past';
    widthPercent: number;
}

/**
 * Single vendor row displayed inside a day’s swimlane timeline.
 */
export interface VendorTimelineRow {
    firstName: string;
    hoursLabel: string;
    isActive: boolean;
    name: string;
    overlapFirstNames: string[];
    shifts: VendorTimelineShift[];
    vendorId: number;
}

/**
 * Serialisable swimlane timeline data for a single logical festival day.
 */
export interface VendorScheduleTimelineDay {
    activeCount: number;
    coverageLabel?: string;
    fullLabel: string;
    id: string;
    isToday: boolean;
    nowMarker?: { label: string; percent: number };
    rows: VendorTimelineRow[];
    shortLabel: string;
    ticks: VendorTimelineTick[];
    weekdayLabel: string;
}

/**
 * Complete serialisable projection consumed by `<VendorScheduleTimeline>`.
 */
export interface VendorScheduleTimeline {
    days: VendorScheduleTimelineDay[];
    initialDayId: string;
}

const roundPercent = (value: number) => Math.round(value * 100) / 100;

/**
 * Resolves the inclusive logical festival date range spanned by `event` and `shifts`.
 */
function resolveLogicalDateRange(
    event: Pick<CachedEvent, 'endTime' | 'startTime' | 'timeZone'>,
    shifts: readonly ParsedVendorShift[])
{
    const { timeZone } = event;
    let minDate = getLogicalDate(event.startTime.withTimeZone(timeZone));
    const eventEndMs = event.endTime.epochMilliseconds > event.startTime.epochMilliseconds
        ? event.endTime.epochMilliseconds - 1
        : event.endTime.epochMilliseconds;
    let maxDate = getLogicalDate(toEventTime(eventEndMs, timeZone));

    for (const shift of shifts) {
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
 * Computes trimmed whole-hour axis bounds within `[dayStart, dayEnd]`, enforcing a minimum span.
 */
function resolveAxisBounds(
    dayStart: Temporal.ZonedDateTime,
    dayEnd: Temporal.ZonedDateTime,
    minStartMs: number,
    maxEndMs: number,
    timeZone: string)
{
    const zeroSubHour = { minute: 0, second: 0, millisecond: 0, microsecond: 0, nanosecond: 0 };
    const rawStart = toEventTime(minStartMs, timeZone).with(zeroSubHour);
    const maxZdt = toEventTime(maxEndMs, timeZone);
    const onHour = maxZdt.minute === 0 && maxZdt.second === 0 && maxZdt.millisecond === 0 &&
        maxZdt.microsecond === 0 && maxZdt.nanosecond === 0;
    const rawEnd = onHour ? maxZdt : maxZdt.with(zeroSubHour).add({ hours: 1 });

    let axisStart = rawStart.epochMilliseconds < dayStart.epochMilliseconds ? dayStart : rawStart;
    let axisEnd = rawEnd.epochMilliseconds > dayEnd.epochMilliseconds ? dayEnd : rawEnd;

    const minSpanMs = kMinimumAxisHours * kHourMs;
    if (axisEnd.epochMilliseconds - axisStart.epochMilliseconds < minSpanMs) {
        const extended = axisStart.add({ hours: kMinimumAxisHours });
        axisEnd = extended.epochMilliseconds > dayEnd.epochMilliseconds ? dayEnd : extended;
    }
    if (axisEnd.epochMilliseconds - axisStart.epochMilliseconds < minSpanMs) {
        const shifted = axisEnd.subtract({ hours: kMinimumAxisHours });
        axisStart = shifted.epochMilliseconds < dayStart.epochMilliseconds ? dayStart : shifted;
    }

    return { axisEnd, axisStart };
}

/**
 * Builds evenly spaced DST-safe axis ticks, replacing a crowded penultimate tick when it sits less
 * than half a step from the end label.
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
    for (let cursor = axisStart; cursor.epochMilliseconds < endMs;
        cursor = cursor.add({ hours: stepHours }))
    {
        const ms = cursor.epochMilliseconds;
        entries.push({
            ms,
            tick: {
                label: formatDate(cursor, 'HH:mm'),
                percent: roundPercent(((ms - startMs) / spanMs) * 100),
            },
        });
    }

    const endTick: VendorTimelineTick = { label: formatDate(axisEnd, 'HH:mm'), percent: 100 };
    const last = entries[entries.length - 1];
    if (entries.length > 1 && last && endMs - last.ms < stepHours * 0.5 * kHourMs)
        entries[entries.length - 1] = { ms: endMs, tick: endTick };
    else
        entries.push({ ms: endMs, tick: endTick });

    return entries.map(entry => entry.tick);
}

/**
 * Returns sorted first names of other vendors whose shifts strictly overlap `targetShifts`.
 */
function computeOverlapFirstNames(
    vendorId: number,
    targetShifts: readonly ParsedVendorShift[],
    shiftsByVendor: Map<number, ParsedVendorShift[]>,
    vendorMap: Map<number, VendorScheduleMember>): string[]
{
    const names: string[] = [];
    for (const [ otherId, otherShifts ] of shiftsByVendor) {
        const member = otherId !== vendorId ? vendorMap.get(otherId) : undefined;
        if (!member)
            continue;

        const overlaps = targetShifts.some(target =>
            otherShifts.some(other => target.startMs < other.endMs && other.startMs < target.endMs));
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
    const clippedByVendor = new Map<number, ParsedVendorShift[]>();
    let minStartMs = Number.POSITIVE_INFINITY;
    let maxEndMs = Number.NEGATIVE_INFINITY;

    for (const shift of parsedShifts) {
        if (!vendorMap.has(shift.vendorId) ||
            shift.endMs <= dayStart.epochMilliseconds ||
            shift.startMs >= dayEnd.epochMilliseconds)
            continue;

        const startMs = Math.max(shift.startMs, dayStart.epochMilliseconds);
        const endMs = Math.min(shift.endMs, dayEnd.epochMilliseconds);
        if (endMs <= startMs)
            continue;

        minStartMs = Math.min(minStartMs, startMs);
        maxEndMs = Math.max(maxEndMs, endMs);

        const list = clippedByVendor.get(shift.vendorId) ?? [];
        list.push({ endMs, id: shift.id, startMs, vendorId: shift.vendorId });
        clippedByVendor.set(shift.vendorId, list);
    }

    const baseDay = {
        fullLabel: formatDate(date, 'dddd, MMMM D'),
        id: date.toString(),
        isToday,
        shortLabel: formatDate(date, 'ddd'),
        weekdayLabel: formatDate(date, 'dddd'),
    };
    if (!clippedByVendor.size)
        return { ...baseDay, activeCount: 0, rows: [ /* none */ ], ticks: [ /* none */ ] };

    const { axisEnd, axisStart } = resolveAxisBounds(
        dayStart, dayEnd, minStartMs, maxEndMs, timeZone);
    const axisStartMs = axisStart.epochMilliseconds;
    const spanMs = axisEnd.epochMilliseconds - axisStartMs;
    const nowMs = currentTime.epochMilliseconds;

    const sortableRows: { earliestStartMs: number; row: VendorTimelineRow }[] = [];
    for (const [ vendorId, vendorShifts ] of clippedByVendor) {
        const member = vendorMap.get(vendorId)!;
        vendorShifts.sort((lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs);

        const shifts: VendorTimelineShift[] = vendorShifts.map(shift => {
            const leftPercent = roundPercent(((shift.startMs - axisStartMs) / spanMs) * 100);
            const rawWidth = ((shift.endMs - shift.startMs) / spanMs) * 100;
            const widthPercent = roundPercent(
                Math.min(100 - leftPercent, Math.max(kMinimumShiftWidthPercent, rawWidth)));
            return {
                endLabel: formatDate(toEventTime(shift.endMs, timeZone), 'HH:mm'),
                id: shift.id,
                leftPercent,
                startLabel: formatDate(toEventTime(shift.startMs, timeZone), 'HH:mm'),
                state: getTimeslotTiming(shift.startMs, shift.endMs, nowMs).state,
                widthPercent,
            };
        });

        sortableRows.push({
            earliestStartMs: vendorShifts[0].startMs,
            row: {
                firstName: member.firstName,
                hoursLabel: shifts.map(s => `${s.startLabel}–${s.endLabel}`).join(' · '),
                isActive: shifts.some(s => s.state === 'active'),
                name: member.name,
                overlapFirstNames: computeOverlapFirstNames(
                    vendorId, vendorShifts, clippedByVendor, vendorMap),
                shifts,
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
    const nowMarker = isToday && nowMs >= axisStartMs && nowMs <= axisEnd.epochMilliseconds
        ? {
            label: formatDate(currentTime.withTimeZone(timeZone), 'HH:mm'),
            percent: roundPercent(((nowMs - axisStartMs) / spanMs) * 100),
        }
        : undefined;

    return {
        ...baseDay,
        activeCount: rows.filter(row => row.isActive).length,
        coverageLabel:
            `${formatDate(toEventTime(minStartMs, timeZone), 'HH:mm')}–` +
            `${formatDate(toEventTime(maxEndMs, timeZone), 'HH:mm')}`,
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
    const parsedShifts: ParsedVendorShift[] = [];
    for (const shift of shifts) {
        const startMs = Temporal.Instant.from(shift.start).epochMilliseconds;
        const endMs = Temporal.Instant.from(shift.end).epochMilliseconds;
        if (endMs > startMs)
            parsedShifts.push({ endMs, id: shift.id, startMs, vendorId: shift.vendorId });
    }

    const { maxDate, minDate } = resolveLogicalDateRange(event, parsedShifts);
    const currentLogicalDate = getLogicalDate(currentTime.withTimeZone(timeZone));
    const initialDate = Temporal.PlainDate.compare(currentLogicalDate, minDate) <= 0
        ? minDate
        : (Temporal.PlainDate.compare(currentLogicalDate, maxDate) >= 0
            ? maxDate
            : currentLogicalDate);

    const vendorMap = new Map(vendors.map(vendor => [ vendor.id, vendor ]));
    const days: VendorScheduleTimelineDay[] = [];
    for (let date = minDate; Temporal.PlainDate.compare(date, maxDate) <= 0;
        date = date.add({ days: 1 }))
    {
        const isToday = Temporal.PlainDate.compare(date, currentLogicalDate) === 0;
        days.push(buildTimelineDay(date, parsedShifts, vendorMap, currentTime, isToday, timeZone));
    }

    return { days, initialDayId: initialDate.toString() };
}
