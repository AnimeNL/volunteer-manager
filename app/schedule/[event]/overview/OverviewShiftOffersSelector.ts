// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './overviewTeamSummaries';
import { buildOverviewTeamSummaries } from './overviewTeamSummaries';
import { formatTimeRange, toEventTime } from '../lib/programTime';

/** Single pending shift offer surfaced to a team lead on the schedule portal overview. */
export interface OverviewPendingShiftOffer {
    assignmentId: number;
    avatar?: string;
    firstName: string;
    name: string;
    offerRequestedMs: number;
    phoneNumber?: string;
    shiftName: string;
    shiftTimeLabel: string;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    userId: number;
}

/** Resolved pending shift offers data rendered by `<OverviewShiftOffersCard>`. */
export interface OverviewShiftOffersData {
    offers: OverviewPendingShiftOffer[];
    teams: OverviewTeamSummary[];
}

interface OverviewShiftOffersInput {
    eventState: EventState;
    leadTeams: readonly EventTeam[];
    pending: ReturnType<EventState['shifts']['getPendingShiftOffers']>;
}

/**
 * Projects future pending shift offers for the provided updatable, subscribed lead teams into
 * overview display rows ordered by shift start time ascending.
 */
export function selectOverviewShiftOffers(
    input: OverviewShiftOffersInput): OverviewShiftOffersData | undefined
{
    const { eventState, leadTeams, pending } = input;
    if (!leadTeams.length || !pending.length)
        return undefined;

    const leadTeamById = new Map<number, EventTeam>(leadTeams.map(team => [ team.id, team ]));
    const offers: OverviewPendingShiftOffer[] = [];
    const teamIds: number[] = [];

    for (const assignment of pending) {
        const shift = eventState.shifts.getShift(assignment.shiftId);
        const volunteer = eventState.volunteers.getVolunteer(assignment.userId);
        const team = leadTeamById.get(assignment.teamId);
        if (!shift || !volunteer || !team || assignment.offerRequestedMs === undefined)
            continue;

        offers.push({
            assignmentId: assignment.id,
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            name: volunteer.name,
            offerRequestedMs: assignment.offerRequestedMs,
            phoneNumber: volunteer.phoneNumber,
            shiftName: shift.name,
            shiftTimeLabel: formatTimeRange(
                toEventTime(assignment.startMs, eventState.timeZone),
                toEventTime(assignment.endMs, eventState.timeZone),
                { includeDay: true }),
            teamColourDark: team.colourDark,
            teamColourLight: team.colourLight,
            teamName: team.name,
            userId: volunteer.id,
        });
        teamIds.push(team.id);
    }

    if (!offers.length)
        return undefined;

    return { offers, teams: buildOverviewTeamSummaries(leadTeams, teamIds) };
}
