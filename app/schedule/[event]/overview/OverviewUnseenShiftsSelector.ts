// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './overviewTeamSummaries';
import type { VolunteerAccess } from '../lib/access';
import { buildOverviewTeamSummaries } from './overviewTeamSummaries';

const kLookaheadMs = 30 * 60 * 1000;
const kMinuteMs = 60 * 1000;
const kHourMs = 60 * 60 * 1000;

interface OverviewUnseenVolunteer {
    avatar?: string;
    firstName: string;
    id: number;
    minutesUntil: number;
    name: string;
    shiftName: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
}

/** Resolved unseen-shift warning data rendered by `<OverviewUnseenShiftsCard>`. */
export interface OverviewUnseenShiftsData {
    teams: OverviewTeamSummary[];
    volunteers: OverviewUnseenVolunteer[];
}

interface OverviewUnseenShiftsInput {
    eventState?: EventState;
    lastSeenByUser: ReadonlyMap<number, number>;
    nowMs: number;
    thresholdHours: number;
    viewerUserId: number;
    volunteers: VolunteerAccess;
}

/**
 * Selects volunteers in teams led by the signed-in viewer who have a contribution shift starting
 * within 30 minutes and have not opened the schedule portal within `thresholdHours`.
 */
export function selectOverviewUnseenShifts(
    input: OverviewUnseenShiftsInput): OverviewUnseenShiftsData | undefined
{
    const { eventState, lastSeenByUser, nowMs, thresholdHours, viewerUserId, volunteers } = input;
    if (!eventState || !volunteers.hasLeadTeams() || thresholdHours <= 0)
        return undefined;

    const thresholdMs = thresholdHours * kHourMs;
    const lookaheadEndMs = nowMs + kLookaheadMs;
    const leadTeams = volunteers.getLeadTeams();
    const earliestByUser = new Map<number, {
        shiftName: string;
        startMs: number;
        team: EventTeam;
    }>();

    for (const team of leadTeams) {
        const shifts = eventState.shifts.getShifts({ teamId: team.id })
            .filter(shift => shift.countsContribution);

        for (const shift of shifts) {
            for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
                if (assignment.userId === viewerUserId ||
                    assignment.startMs <= nowMs || assignment.startMs > lookaheadEndMs)
                    continue;

                const lastSeenMs = lastSeenByUser.get(assignment.userId);
                if (lastSeenMs !== undefined && nowMs - lastSeenMs < thresholdMs)
                    continue;

                const existing = earliestByUser.get(assignment.userId);
                if (!existing || assignment.startMs < existing.startMs)
                    earliestByUser.set(assignment.userId,
                        { shiftName: shift.name, startMs: assignment.startMs, team });
            }
        }
    }

    const flagged: OverviewUnseenVolunteer[] = [];
    const flaggedTeamIds: number[] = [];

    for (const [ userId, candidate ] of earliestByUser) {
        const volunteer = eventState.volunteers.getVolunteer(userId);
        if (!volunteer)
            continue;

        flagged.push({
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            id: volunteer.id,
            minutesUntil: Math.max(1, Math.ceil((candidate.startMs - nowMs) / kMinuteMs)),
            name: volunteer.name,
            shiftName: candidate.shiftName,
            teamColourDark: candidate.team.colourDark,
            teamColourLight: candidate.team.colourLight,
            teamName: candidate.team.name,
        });
        flaggedTeamIds.push(candidate.team.id);
    }

    if (!flagged.length)
        return undefined;

    flagged.sort((lhs, rhs) =>
        lhs.firstName.localeCompare(rhs.firstName) || lhs.name.localeCompare(rhs.name));

    return { teams: buildOverviewTeamSummaries(leadTeams, flaggedTeamIds), volunteers: flagged };
}
