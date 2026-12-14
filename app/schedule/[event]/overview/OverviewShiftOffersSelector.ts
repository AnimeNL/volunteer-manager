// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './OverviewExpandableCard';
import type { VolunteerAccess } from '../lib/access';
import { formatTimeRange, toEventTime } from '../lib/programTime';

/**
 * Single pending shift offer surfaced to a team lead on the schedule portal overview.
 */
interface OverviewPendingShiftOffer {
    assignmentId: number;
    avatar?: string;
    firstName: string;
    name: string;
    shiftName: string;
    shiftTimeLabel: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    teamSlug: string;
}

/**
 * Resolved pending shift offers data rendered by `<OverviewShiftOffersCard>`.
 */
export interface OverviewShiftOffersData {
    offers: OverviewPendingShiftOffer[];
    teams: OverviewTeamSummary[];
}

/**
 * Inputs required to select pending shift offers from in-memory event state.
 */
interface OverviewShiftOffersInput {
    eventState?: EventState;
    nowMs: number;
    volunteers: VolunteerAccess;
}

/**
 * Selects future pending shift offers (`offerRequestedMs !== undefined && !available`) for teams
 * led by the signed-in viewer, ordered by shift start time ascending.
 */
export function selectOverviewShiftOffers(
    input: OverviewShiftOffersInput): OverviewShiftOffersData | undefined
{
    const { eventState, nowMs, volunteers } = input;
    if (!eventState || !volunteers.hasLeadTeams())
        return undefined;

    const leadTeams = volunteers.getLeadTeams();
    const leadTeamById = new Map<number, EventTeam>(leadTeams.map(team => [ team.id, team ]));
    const pending = eventState.shifts.getPendingShiftOffers({
        afterMs: nowMs,
        teamIds: new Set(leadTeamById.keys()),
    });

    if (!pending.length)
        return undefined;

    const offers: OverviewPendingShiftOffer[] = [];
    const teamCounts = new Map<number, number>();

    for (const assignment of pending) {
        const shift = eventState.shifts.getShift(assignment.shiftId);
        const volunteer = eventState.volunteers.getVolunteer(assignment.userId);
        const team = leadTeamById.get(assignment.teamId);
        if (!shift || !volunteer || !team)
            continue;

        const start = toEventTime(assignment.startMs, eventState.timeZone);
        const end = toEventTime(assignment.endMs, eventState.timeZone);

        offers.push({
            assignmentId: assignment.id,
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            name: volunteer.name,
            shiftName: shift.name,
            shiftTimeLabel: formatTimeRange(start, end, { includeDay: true }),
            teamColourDark: team.colourDark,
            teamColourLight: team.colourLight,
            teamName: team.name,
            teamSlug: team.slug,
        });

        teamCounts.set(team.id, (teamCounts.get(team.id) ?? 0) + 1);
    }

    if (!offers.length)
        return undefined;

    const teams: OverviewTeamSummary[] = [];
    for (const team of leadTeams) {
        const count = teamCounts.get(team.id) ?? 0;
        if (count > 0) {
            teams.push({
                colourDark: team.colourDark,
                colourLight: team.colourLight,
                count,
                name: team.name,
                slug: team.slug,
            });
        }
    }

    return { offers, teams };
}
