// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './OverviewExpandableCard';
import type { VolunteerAccess } from '../lib/access';
import { formatShortRelativeTime } from '../lib/format';

/**
 * Lookahead window (30 minutes) before a shift starts during which unseen-schedule warnings apply.
 */
const kLookaheadMs = 30 * 60 * 1000;

const kMinuteMs = 60 * 1000;
const kHourMs = 60 * 60 * 1000;

/**
 * Single volunteer flagged for not having opened the schedule ahead of an upcoming shift.
 */
export interface OverviewUnseenVolunteer {
    avatar?: string;
    firstName: string;
    id: number;
    lastSeenLabel: string;
    minutesUntil: number;
    name: string;
    phoneNumber?: string;
    shiftName: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
}

/**
 * Resolved unseen-shift warning data rendered by `<OverviewUnseenShiftsCard>`.
 */
export interface OverviewUnseenShiftsData {
    teams: OverviewTeamSummary[];
    volunteers: OverviewUnseenVolunteer[];
}

/**
 * Inputs required to evaluate unseen upcoming shifts from in-memory event state and last-seen map.
 */
interface OverviewUnseenShiftsInput {
    eventState?: EventState;
    lastSeenByUser: ReadonlyMap<number, number>;
    nowMs: number;
    thresholdHours: number;
    viewerUserId: number;
    volunteers: VolunteerAccess;
}

interface UnseenCandidate {
    shiftName: string;
    startMs: number;
    team: EventTeam;
    userId: number;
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

    const leadTeams = eventState.volunteers.getTeams()
        .filter(team => volunteers.isTeamLead(team.id))
        .sort((lhs, rhs) => {
            const lhsMember = volunteers.isMemberTeam(lhs.id) ? 0 : 1;
            const rhsMember = volunteers.isMemberTeam(rhs.id) ? 0 : 1;
            if (lhsMember !== rhsMember)
                return lhsMember - rhsMember;

            return lhs.name.localeCompare(rhs.name);
        });

    const earliestByUser = new Map<number, UnseenCandidate>();

    for (const team of leadTeams) {
        const contributionShifts = eventState.shifts.getShifts({ teamId: team.id })
            .filter(shift => shift.countsContribution);

        for (const shift of contributionShifts) {
            for (const assignment of eventState.shifts.getAssignmentsForShift(shift.id)) {
                if (assignment.userId === viewerUserId)
                    continue;
                if (assignment.startMs <= nowMs || assignment.startMs > lookaheadEndMs)
                    continue;

                const lastSeenMs = lastSeenByUser.get(assignment.userId);
                if (lastSeenMs !== undefined && nowMs - lastSeenMs < thresholdMs)
                    continue;

                const existing = earliestByUser.get(assignment.userId);
                if (!existing || assignment.startMs < existing.startMs) {
                    earliestByUser.set(assignment.userId, {
                        shiftName: shift.name,
                        startMs: assignment.startMs,
                        team,
                        userId: assignment.userId,
                    });
                }
            }
        }
    }

    if (!earliestByUser.size)
        return undefined;

    const flagged: OverviewUnseenVolunteer[] = [];
    const teamCounts = new Map<number, number>();

    for (const candidate of earliestByUser.values()) {
        const volunteer = eventState.volunteers.getVolunteer(candidate.userId);
        if (!volunteer)
            continue;

        const accessResult = volunteers.queryVolunteer(candidate.userId);
        const lastSeenMs = lastSeenByUser.get(candidate.userId);

        flagged.push({
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            id: volunteer.id,
            lastSeenLabel: lastSeenMs !== undefined
                ? `Last seen ${formatShortRelativeTime(lastSeenMs, nowMs)}`
                : 'Not seen yet',
            minutesUntil: Math.max(1, Math.ceil((candidate.startMs - nowMs) / kMinuteMs)),
            name: volunteer.name,
            phoneNumber: accessResult?.canViewPhoneNumber ? volunteer.phoneNumber : undefined,
            shiftName: candidate.shiftName,
            teamColourDark: candidate.team.colourDark,
            teamColourLight: candidate.team.colourLight,
            teamName: candidate.team.name,
        });

        teamCounts.set(candidate.team.id, (teamCounts.get(candidate.team.id) ?? 0) + 1);
    }

    if (!flagged.length)
        return undefined;

    flagged.sort((lhs, rhs) =>
        lhs.minutesUntil - rhs.minutesUntil ||
        lhs.firstName.localeCompare(rhs.firstName) ||
        lhs.name.localeCompare(rhs.name));

    const teams: OverviewTeamSummary[] = [];
    for (const team of leadTeams) {
        const count = teamCounts.get(team.id);
        if (count) {
            teams.push({
                colourDark: team.colourDark,
                colourLight: team.colourLight,
                count,
                name: team.name,
                slug: team.slug,
            });
        }
    }

    return { teams, volunteers: flagged };
}
