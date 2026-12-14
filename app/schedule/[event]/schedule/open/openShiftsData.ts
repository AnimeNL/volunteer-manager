// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { EventShiftAssignment, EventState } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { formatShiftLocationLabel, formatTimeRange, groupEntriesByDay, toEventTime }
    from '../../lib/programTime';
import { readSetting } from '@lib/Settings';

/**
 * Serializable open shift entry rendered on `/schedule/[event]/schedule/open`.
 */
export interface OpenShiftEntry {
    clash?: {
        time: string;
        title: string;
    };
    endMs: number;
    fullTime: string;
    id: number;
    isOwnOffer: boolean;
    isPast: boolean;
    location?: string;
    startMs: number;
    teamColour: string;
    teamName: string;
    time: string;
    title: string;
}

/**
 * Logical festival day grouping open shifts on `/schedule/[event]/schedule/open`.
 */
export interface OpenShiftsDay {
    dateKey: string;
    entries: OpenShiftEntry[];
    label: string;
}

/**
 * Returns the first shift assignment that overlaps `[openShift.startMs, openShift.endMs)` using
 * half-open intervals so adjacent back-to-back shifts do not clash.
 */
export function findClashingAssignment(
    openShift: { endMs: number; startMs: number },
    assignments: readonly EventShiftAssignment[]): EventShiftAssignment | undefined
{
    return assignments.find(assignment =>
        openShift.startMs < assignment.endMs && openShift.endMs > assignment.startMs);
}

/**
 * Returns the set of team IDs the volunteer belongs to where scheduling is enabled.
 */
export function getEligibleTeamIds(eventState: EventState, userId: number): Set<number> {
    const volunteer = eventState.volunteers.getVolunteer(userId);
    if (!volunteer)
        return new Set();

    const eligibleTeamIds = new Set<number>();
    for (const participation of volunteer.participations) {
        const team = eventState.volunteers.getTeam(participation.teamId);
        if (team?.enableScheduling)
            eligibleTeamIds.add(team.id);
    }

    return eligibleTeamIds;
}

/**
 * Returns the number of future open shifts available for the signed-in volunteer's teams.
 */
export async function getOpenShiftsCount(context: ScheduleAccessContext): Promise<number> {
    if (!context.eventState || !await readSetting('schedule-enable-open-shifts'))
        return 0;

    const teamIds = getEligibleTeamIds(context.eventState, context.user.id);
    if (!teamIds.size)
        return 0;

    return context.eventState.shifts.getOpenShifts({
        afterMs: context.currentTime.epochMilliseconds,
        teamIds,
    }).length;
}

/**
 * Loads future open shifts for the signed-in volunteer's teams, strictly ordered by start time and
 * grouped by logical festival day, annotated with any clashing shift on the volunteer's schedule.
 */
export async function getOpenShiftsData(
    context: ScheduleAccessContext): Promise<OpenShiftsDay[]>
{
    const { currentTime, eventState, user } = context;
    if (!eventState)
        return [];

    const teamIds = getEligibleTeamIds(eventState, user.id);
    if (!teamIds.size)
        return [];

    const openShifts = eventState.shifts.getOpenShifts({
        afterMs: currentTime.epochMilliseconds,
        teamIds,
    });
    if (!openShifts.length)
        return [];

    const timeZone = eventState.timeZone;
    const myAssignments = eventState.shifts.getAssignmentsForVolunteer(user.id);
    const entries: OpenShiftEntry[] = [];

    for (const openShift of openShifts) {
        const shift = eventState.shifts.getShift(openShift.shiftId);
        const team = eventState.volunteers.getTeam(openShift.teamId);
        if (!shift || !team)
            continue;

        const start = toEventTime(openShift.startMs, timeZone);
        const end = toEventTime(openShift.endMs, timeZone);

        const isOwnOffer = openShift.userId === user.id;
        const clashing = isOwnOffer ? undefined : findClashingAssignment(openShift, myAssignments);
        const clashingShift = clashing ? eventState.shifts.getShift(clashing.shiftId) : undefined;
        const clash = clashing && clashingShift
            ? {
                time: formatTimeRange(
                    toEventTime(clashing.startMs, timeZone),
                    toEventTime(clashing.endMs, timeZone)),
                title: clashingShift.name,
            }
            : undefined;

        entries.push({
            clash,
            endMs: openShift.endMs,
            fullTime: formatTimeRange(start, end, { includeDay: true }),
            id: openShift.id,
            isOwnOffer,
            isPast: false,
            location: formatShiftLocationLabel(eventState, shift),
            startMs: openShift.startMs,
            teamColour: shift.colour ?? team.colourDark,
            teamName: team.name,
            time: formatTimeRange(start, end),
            title: shift.name,
        });
    }

    return groupEntriesByDay(entries, timeZone).map(({ dateKey, entries: dayEntries, label }) => ({
        dateKey,
        entries: dayEntries,
        label,
    }));
}
