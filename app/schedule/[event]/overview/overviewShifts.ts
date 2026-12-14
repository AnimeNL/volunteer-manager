// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventState } from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, getLogicalDate, getTimeslotTiming, resolveTimeWithLogicalDay,
    toEventTime } from '../lib/programTime';

/**
 * Active shift summary rendered in `<OverviewShiftCard>`.
 */
interface OverviewActiveShift {
    id: number;
    location?: string;
    mapLocationId?: number;
    progress: number;
    title: string;
    until: string;
}

/**
 * Next upcoming shift summary rendered in `<OverviewShiftCard>`.
 */
interface OverviewUpcomingShift {
    id: number;
    location?: string;
    mapLocationId?: number;
    startLabel: string;
    title: string;
}

/**
 * Completed shift contribution summary rendered in `<OverviewCompletedCard>`.
 */
export interface OverviewCompletedSummary {
    shiftCount: number;
    totalMinutes: number;
}

/**
 * Current and next upcoming shift summaries for the signed-in volunteer on the overview page.
 */
export interface OverviewShifts {
    active?: OverviewActiveShift;
    completed?: OverviewCompletedSummary;
    upcoming?: OverviewUpcomingShift;
}

/**
 * Minimal viewer and event context required to load overview shifts.
 */
interface OverviewShiftsContext {
    currentTime: Temporal.ZonedDateTime;
    event: { mapUrl?: string };
    eventState?: EventState;
    user: { id: number };
}

function resolveMappedLocationId(
    hasMap: boolean,
    eventState: EventState,
    locationId: number | undefined): number | undefined
{
    if (!hasMap || locationId === undefined)
        return undefined;

    return eventState.program.getLocation(locationId)?.polygon ? locationId : undefined;
}

/**
 * Returns the signed-in volunteer's current active shift and next upcoming shift for the overview
 * page, a `completed` flag when all assigned shifts have ended, or `undefined` when they have no
 * shifts at all.
 */
export function getOverviewShifts(context: OverviewShiftsContext): OverviewShifts | undefined {
    const { eventState } = context;
    if (!eventState)
        return undefined;

    const hasMap = Boolean(context.event.mapUrl);
    const nowMs = context.currentTime.epochMilliseconds;
    const nowLogicalDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));
    const volunteerState = eventState.at(context.currentTime).volunteer(context.user.id);

    const activeAssignment = volunteerState?.activeAssignments[0];
    const nextAssignment = volunteerState
        ? volunteerState.nextShift
        : eventState.shifts.getNextAssignmentForVolunteer(context.user.id, nowMs);

    let active: OverviewActiveShift | undefined;
    if (activeAssignment) {
        const shift = eventState.shifts.getShift(activeAssignment.shiftId);
        if (shift) {
            const end = toEventTime(activeAssignment.endMs, eventState.timeZone);
            const { progress } = getTimeslotTiming(
                activeAssignment.startMs, activeAssignment.endMs, nowMs);

            active = {
                id: activeAssignment.id,
                location: formatShiftLocationLabel(eventState, shift),
                mapLocationId: resolveMappedLocationId(hasMap, eventState, shift.locationId),
                progress: progress ?? 0,
                title: shift.name,
                until: formatDate(end, 'HH:mm'),
            };
        }
    }

    let upcoming: OverviewUpcomingShift | undefined;
    if (nextAssignment) {
        const shift = eventState.shifts.getShift(nextAssignment.shiftId);
        if (shift) {
            const { sameLogicalDay, time: start } = resolveTimeWithLogicalDay(
                nextAssignment.startMs, nowLogicalDate, eventState.timeZone);
            const startLabel = sameLogicalDay
                ? `at ${formatDate(start, 'HH:mm')}`
                : `${formatDate(start, 'ddd')} at ${formatDate(start, 'HH:mm')}`;

            upcoming = {
                id: nextAssignment.id,
                location: formatShiftLocationLabel(eventState, shift),
                mapLocationId: resolveMappedLocationId(hasMap, eventState, shift.locationId),
                startLabel,
                title: shift.name,
            };
        }
    }

    if (!active && !upcoming) {
        const assignments = eventState.shifts.getAssignmentsForVolunteer(context.user.id);
        if (!assignments.length)
            return undefined;

        const totalMinutes = assignments.reduce((sum, assignment) => {
            return sum + Math.max(0, Math.round((assignment.endMs - assignment.startMs) / 60_000));
        }, 0);

        return {
            completed: {
                shiftCount: assignments.length,
                totalMinutes,
            },
        };
    }

    return { active, upcoming };
}
