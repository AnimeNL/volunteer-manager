// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment, EventState, EventTeam } from '@lib/event';
import type { VolunteerAccess } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import { toEventTime } from '../lib/programTime';

/**
 * Maximum lookahead window (4 hours) for upcoming backup volunteers shown in the expanded drawer.
 */
const kUpcomingLookaheadMs = 4 * 60 * 60 * 1000;

/**
 * Milliseconds per minute used to compute remaining and lead-time minute counts.
 */
const kMinuteMs = 60 * 1000;

/**
 * Active backup volunteer entry displayed in `<OverviewBackupCard>`.
 */
export interface OverviewBackupVolunteer {
    avatar?: string;
    firstName: string;
    id: number;
    minutesRemaining: number;
    name: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    until: string;
}

/**
 * Upcoming backup volunteer entry displayed in the "Up next" footer and expanded drawer.
 */
export interface OverviewUpcomingBackupVolunteer {
    avatar?: string;
    firstName: string;
    from: string;
    id: number;
    minutesUntil: number;
    name: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    until: string;
}

/**
 * Per-team active backup count summary rendered as right-hand team pills in `<OverviewBackupCard>`.
 */
export interface OverviewBackupTeamSummary {
    colourDark: string;
    colourLight: string;
    count: number;
    name: string;
    slug: string;
}

/**
 * Resolved active and upcoming backup volunteer data for the overview page.
 */
export interface OverviewBackupData {
    active: OverviewBackupVolunteer[];
    teams: OverviewBackupTeamSummary[];
    upcoming: OverviewUpcomingBackupVolunteer[];
}

/**
 * Minimal viewer and event context required to compute overview backup availability.
 */
interface OverviewBackupContext {
    currentTime: Temporal.ZonedDateTime;
    eventState?: EventState;
    volunteers: VolunteerAccess;
}

/**
 * Collects visible active and lookahead-window upcoming backup assignments for a single team.
 */
function collectTeamBackupAssignments(
    eventState: EventState,
    volunteers: VolunteerAccess,
    teamId: number,
    nowMs: number): { activeByUser: Map<number, number>; upcoming: EventShiftAssignment[] }
{
    const backupShifts = eventState.shifts.getShifts({ teamId }).filter(shift => shift.isBackup);
    const futureByUser = new Map<number, EventShiftAssignment[]>();
    const activeByUser = new Map<number, number>();
    const upcoming: EventShiftAssignment[] = [];

    for (const shift of backupShifts) {
        for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
            if (!volunteers.canSeeShift(assignment.id) || assignment.endMs <= nowMs)
                continue;

            if (assignment.startMs <= nowMs) {
                const existingEnd = activeByUser.get(assignment.userId) ?? 0;
                if (assignment.endMs > existingEnd)
                    activeByUser.set(assignment.userId, assignment.endMs);
            } else if (assignment.startMs - nowMs <= kUpcomingLookaheadMs) {
                upcoming.push(assignment);
                const list = futureByUser.get(assignment.userId) ?? [];
                list.push(assignment);
                futureByUser.set(assignment.userId, list);
            }
        }
    }

    // Merge contiguous back-to-back backup shifts for an already-active volunteer so they are not
    // falsely flagged as ending soon and repeated under "Up next".
    for (const [ userId, initialEndMs ] of activeByUser) {
        const future = futureByUser.get(userId);
        if (!future?.length)
            continue;

        future.sort((a, b) => a.startMs - b.startMs);
        let extendedEndMs = initialEndMs;
        for (const next of future) {
            if (next.startMs <= extendedEndMs && next.endMs > extendedEndMs)
                extendedEndMs = next.endMs;
        }
        activeByUser.set(userId, extendedEndMs);
    }

    return { activeByUser, upcoming };
}

/**
 * Selects the earliest upcoming handover wave from `upcoming` assignments, excluding volunteers
 * whose active backup shift already covers that start time.
 */
function selectEarliestUpcoming(
    upcoming: EventShiftAssignment[],
    activeByUser: Map<number, number>): EventShiftAssignment[]
{
    const eligible = upcoming.filter(assignment => {
        const activeEndMs = activeByUser.get(assignment.userId);
        return activeEndMs === undefined || assignment.startMs > activeEndMs;
    });

    if (!eligible.length)
        return [];

    let earliestStartMs = Infinity;
    for (const assignment of eligible) {
        if (assignment.startMs < earliestStartMs)
            earliestStartMs = assignment.startMs;
    }

    const byUser = new Map<number, EventShiftAssignment>();
    for (const assignment of eligible) {
        if (assignment.startMs !== earliestStartMs)
            continue;

        const existing = byUser.get(assignment.userId);
        if (!existing || assignment.endMs > existing.endMs)
            byUser.set(assignment.userId, assignment);
    }

    return [ ...byUser.values() ];
}

/**
 * Sorts visible teams with the viewer's own teams first, then alphabetically by name.
 */
function sortVisibleTeams(teams: readonly EventTeam[], volunteers: VolunteerAccess): EventTeam[] {
    return teams
        .filter(team => volunteers.canSeeTeam(team.id))
        .sort((lhs, rhs) => {
            const lhsMember = volunteers.isMemberTeam(lhs.id) ? 0 : 1;
            const rhsMember = volunteers.isMemberTeam(rhs.id) ? 0 : 1;
            if (lhsMember !== rhsMember)
                return lhsMember - rhsMember;

            return lhs.name.localeCompare(rhs.name);
        });
}

/**
 * Computes currently active and next upcoming backup volunteers visible to the signed-in viewer
 * from the in-memory `EventState`, returning `undefined` when nobody is currently on backup.
 */
export function getOverviewBackup(context: OverviewBackupContext): OverviewBackupData | undefined {
    const { currentTime, eventState, volunteers } = context;
    if (!eventState)
        return undefined;

    const nowMs = currentTime.epochMilliseconds;
    const visibleTeams = sortVisibleTeams(eventState.volunteers.getTeams(), volunteers);

    const active: OverviewBackupVolunteer[] = [];
    const teams: OverviewBackupTeamSummary[] = [];
    const upcoming: OverviewUpcomingBackupVolunteer[] = [];
    const teamOrder = new Map<string, number>();

    for (const team of visibleTeams) {
        const { activeByUser, upcoming: teamUpcoming } =
            collectTeamBackupAssignments(eventState, volunteers, team.id, nowMs);

        if (activeByUser.size > 0) {
            teamOrder.set(team.name, teams.length);
            const teamActive: OverviewBackupVolunteer[] = [];

            for (const [ userId, endMs ] of activeByUser) {
                const volunteer = eventState.volunteers.getVolunteer(userId);
                if (!volunteer)
                    continue;

                teamActive.push({
                    avatar: volunteer.avatar,
                    firstName: volunteer.firstName,
                    id: volunteer.id,
                    minutesRemaining: Math.max(1, Math.ceil((endMs - nowMs) / kMinuteMs)),
                    name: volunteer.name,
                    teamColourDark: team.colourDark,
                    teamColourLight: team.colourLight,
                    teamName: team.name,
                    until: formatDate(toEventTime(endMs, eventState.timeZone), 'HH:mm'),
                });
            }

            if (teamActive.length > 0) {
                teamActive.sort((lhs, rhs) =>
                    lhs.firstName.localeCompare(rhs.firstName) || lhs.name.localeCompare(rhs.name));
                active.push(...teamActive);
                teams.push({
                    colourDark: team.colourDark,
                    colourLight: team.colourLight,
                    count: teamActive.length,
                    name: team.name,
                    slug: team.slug,
                });
            }
        }

        for (const assignment of selectEarliestUpcoming(teamUpcoming, activeByUser)) {
            const volunteer = eventState.volunteers.getVolunteer(assignment.userId);
            if (!volunteer)
                continue;

            upcoming.push({
                avatar: volunteer.avatar,
                firstName: volunteer.firstName,
                from: formatDate(toEventTime(assignment.startMs, eventState.timeZone), 'HH:mm'),
                id: volunteer.id,
                minutesUntil: Math.max(1, Math.ceil((assignment.startMs - nowMs) / kMinuteMs)),
                name: volunteer.name,
                teamColourDark: team.colourDark,
                teamColourLight: team.colourLight,
                teamName: team.name,
                until: formatDate(toEventTime(assignment.endMs, eventState.timeZone), 'HH:mm'),
            });
        }
    }

    if (!active.length)
        return undefined;

    upcoming.sort((lhs, rhs) => {
        if (lhs.minutesUntil !== rhs.minutesUntil)
            return lhs.minutesUntil - rhs.minutesUntil;

        const lhsOrder = teamOrder.get(lhs.teamName) ?? Number.MAX_SAFE_INTEGER;
        const rhsOrder = teamOrder.get(rhs.teamName) ?? Number.MAX_SAFE_INTEGER;
        if (lhsOrder !== rhsOrder)
            return lhsOrder - rhsOrder;

        return lhs.firstName.localeCompare(rhs.firstName) || lhs.name.localeCompare(rhs.name);
    });

    return { active, teams, upcoming };
}
