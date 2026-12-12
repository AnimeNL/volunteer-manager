// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import type { EventShift, EventState } from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { getEventState } from '@lib/event';
import { getLogicalDate, getTimeslotTiming, resolveTimeWithLogicalDay,
    toEventTime } from '../lib/programTime';

/**
 * Active shift summary rendered in `<OverviewShiftCard>`.
 */
interface OverviewActiveShift {
    id: number;
    location?: string;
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
    startLabel: string;
    title: string;
}

/**
 * Current and next upcoming shift summaries for the signed-in volunteer on the overview page.
 */
export interface OverviewShifts {
    active?: OverviewActiveShift;
    upcoming?: OverviewUpcomingShift;
}

/**
 * Minimal viewer and event context required to load overview shifts.
 */
export interface OverviewShiftsContext {
    currentTime: Temporal.ZonedDateTime;
    event: CachedEvent;
    eventState?: EventState;
    user: { id: number };
}

/**
 * Formats a human-readable location label for `shift`, combining area and location names when they
 * differ.
 */
function formatShiftLocationLabel(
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
 * Request-cached loader resolving the signed-in volunteer's current active shift and next upcoming
 * shift for the overview page.
 */
const resolveOverviewShifts = cache(
    async (
        event: CachedEvent,
        viewerUserId: number,
        currentTime: Temporal.ZonedDateTime,
        providedEventState?: EventState): Promise<OverviewShifts | undefined> =>
    {
        const eventState = providedEventState ?? await getEventState(event);
        if (!eventState)
            return undefined;

        const nowMs = currentTime.epochMilliseconds;
        const nowLogicalDate = getLogicalDate(toEventTime(nowMs, eventState.timeZone));
        const volunteerState = eventState.at(currentTime).volunteer(viewerUserId);

        const activeAssignment = volunteerState?.activeAssignments[0];
        const nextAssignment = volunteerState
            ? volunteerState.nextShift
            : eventState.shifts.getNextAssignmentForVolunteer(viewerUserId, nowMs);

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
                    startLabel,
                    title: shift.name,
                };
            }
        }

        if (!active && !upcoming)
            return undefined;

        return { active, upcoming };
    });

/**
 * Returns the signed-in volunteer's current active shift and next upcoming shift for the overview
 * page, or `undefined` when they have no remaining shifts.
 */
export async function getOverviewShifts(
    context: OverviewShiftsContext): Promise<OverviewShifts | undefined>
{
    return await resolveOverviewShifts(
        context.event, context.user.id, context.currentTime, context.eventState);
}
