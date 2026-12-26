// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventState } from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { formatShiftLocationLabel, getLogicalDate, getTimeslotTiming, resolveTimeWithLogicalDay,
    toEventTime } from '../lib/programTime';

interface OverviewActiveShift {
    id: number;
    location?: string;
    mapLocationId?: number;
    progress: number;
    title: string;
    until: string;
}

interface OverviewUpcomingShift {
    id: number;
    location?: string;
    mapLocationId?: number;
    shortStartLabel?: string;
    startLabel: string;
    title: string;
}

/** Completed shift contribution summary rendered in `<OverviewCompletedCard>`. */
export interface OverviewCompletedSummary {
    shiftCount: number;
    totalMinutes: number;
}

/** Current and next upcoming shift summaries for the signed-in volunteer on Overview. */
export interface OverviewShifts {
    active?: OverviewActiveShift;
    completed?: OverviewCompletedSummary;
    upcoming?: OverviewUpcomingShift;
}

interface OverviewShiftsContext {
    currentTime: Temporal.ZonedDateTime;
    event: { mapUrl?: string };
    eventState?: EventState;
    user: { id: number };
}

/**
 * Returns the signed-in volunteer's current active shift and next upcoming shift for Overview,
 * a `completed` summary once all assigned shifts have ended, or `undefined` if none exist.
 */
export function getOverviewShifts(context: OverviewShiftsContext): OverviewShifts | undefined {
    const { currentTime, event, eventState, user } = context;
    if (!eventState)
        return undefined;

    const mapLocation = (locationId: number | undefined) =>
        event.mapUrl && locationId !== undefined &&
            eventState.program.getLocation(locationId)?.polygon
            ? locationId
            : undefined;

    const nowMs = currentTime.epochMilliseconds;
    const nowLogicalDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));
    const volunteerState = eventState.at(currentTime).volunteer(user.id);
    const activeAssignment = volunteerState?.activeAssignments[0];
    const nextAssignment = volunteerState
        ? volunteerState.nextShift
        : eventState.shifts.getNextAssignmentForVolunteer(user.id, nowMs);

    const activeShift = activeAssignment && eventState.shifts.getShift(activeAssignment.shiftId);
    const active: OverviewActiveShift | undefined = activeAssignment && activeShift ? {
        id: activeAssignment.id,
        location: formatShiftLocationLabel(eventState, activeShift),
        mapLocationId: mapLocation(activeShift.locationId),
        progress: getTimeslotTiming(activeAssignment.startMs, activeAssignment.endMs, nowMs)
            .progress ?? 0,
        title: activeShift.name,
        until: formatDate(toEventTime(activeAssignment.endMs, eventState.timeZone), 'HH:mm'),
    } : undefined;

    const nextShift = nextAssignment && eventState.shifts.getShift(nextAssignment.shiftId);
    let upcoming: OverviewUpcomingShift | undefined;
    if (nextAssignment && nextShift) {
        const { sameLogicalDay, time: start } = resolveTimeWithLogicalDay(
            nextAssignment.startMs, nowLogicalDate, eventState.timeZone);
        upcoming = {
            id: nextAssignment.id,
            location: formatShiftLocationLabel(eventState, nextShift),
            mapLocationId: mapLocation(nextShift.locationId),
            shortStartLabel: sameLogicalDay
                ? undefined
                : `${formatDate(start, 'ddd')} at ${formatDate(start, 'HH:mm')}`,
            startLabel: sameLogicalDay
                ? `at ${formatDate(start, 'HH:mm')}`
                : `${formatDate(start, 'dddd')} at ${formatDate(start, 'HH:mm')}`,
            title: nextShift.name,
        };
    }

    if (!active && !upcoming) {
        const assignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
        if (!assignments.length)
            return undefined;

        const totalMinutes = assignments.reduce((sum, assignment) =>
            sum + Math.max(0, Math.round((assignment.endMs - assignment.startMs) / 60_000)), 0);
        return { completed: { shiftCount: assignments.length, totalMinutes } };
    }

    return { active, upcoming };
}
