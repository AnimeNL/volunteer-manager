// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { AccessControl } from '@lib/auth/access';
import type { EventState, EventTeam } from '@lib/event';
import type { OverviewTeamSummary } from './overviewTeamSummaries';
import type { VolunteerAccess } from '../lib/access';
import { buildOverviewTeamSummaries } from './overviewTeamSummaries';
import { formatTimeRange, toEventTime } from '../lib/programTime';

/**
 * Single pending shift offer surfaced to a team lead on the schedule portal overview.
 */
interface OverviewPendingShiftOffer {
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
    teamSlug: string;
    userId: number;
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
    access: AccessControl;
    eventState?: EventState;
    nowMs: number;
    subscribedTeamIds: ReadonlySet<number>;
    volunteers: VolunteerAccess;
}

/**
 * Selects future pending shift offers (`offerRequestedMs !== undefined && !available`) for teams
 * led by the signed-in viewer that also have an active ShiftOffer subscription and
 * `volunteers.schedules:update` access, ordered by shift start time ascending.
 */
export function selectOverviewShiftOffers(
    input: OverviewShiftOffersInput): OverviewShiftOffersData | undefined
{
    const { access, eventState, nowMs, subscribedTeamIds, volunteers } = input;
    if (!eventState || !volunteers.hasLeadTeams() || !subscribedTeamIds.size)
        return undefined;

    const leadTeams = volunteers.getLeadTeams().filter(team =>
        subscribedTeamIds.has(team.id) &&
        access.can('volunteers.schedules', 'update', {
            event: eventState.eventSlug,
            team: team.slug,
        }));
    if (!leadTeams.length)
        return undefined;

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
        if (!shift || !volunteer || !team || assignment.offerRequestedMs === undefined)
            continue;

        const start = toEventTime(assignment.startMs, eventState.timeZone);
        const end = toEventTime(assignment.endMs, eventState.timeZone);
        const canViewPhone = access.can('volunteers.participation', 'read', {
            event: eventState.eventSlug,
            team: team.slug,
        });

        offers.push({
            assignmentId: assignment.id,
            avatar: volunteer.avatar,
            firstName: volunteer.firstName,
            name: volunteer.name,
            offerRequestedMs: assignment.offerRequestedMs,
            phoneNumber: canViewPhone ? volunteer.phoneNumber : undefined,
            shiftName: shift.name,
            shiftTimeLabel: formatTimeRange(start, end, { includeDay: true }),
            teamColourDark: team.colourDark,
            teamColourLight: team.colourLight,
            teamName: team.name,
            teamSlug: team.slug,
            userId: volunteer.id,
        });

        teamCounts.set(team.id, (teamCounts.get(team.id) ?? 0) + 1);
    }

    if (!offers.length)
        return undefined;

    return { offers, teams: buildOverviewTeamSummaries(leadTeams, teamCounts) };
}
