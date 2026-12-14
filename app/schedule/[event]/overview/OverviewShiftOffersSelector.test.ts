// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { describe, expect, it } from 'vitest';

import type { EventShift, EventShiftAssignment, EventState, EventTeam, EventVolunteer }
    from '@lib/event';
import type { VolunteerAccess } from '../lib/access';
import { selectOverviewShiftOffers } from './OverviewShiftOffersSelector';

const kHourMs = 60 * 60 * 1000;
const kNowMs = 1_780_000_000_000;

const kTeamStewards: EventTeam = {
    colourDark: '#81c784',
    colourLight: '#2e7d32',
    enableDutyBook: true,
    enableScheduling: true,
    id: 1,
    name: 'Stewards',
    slug: 'stewards',
    title: 'Stewards',
};

const kTeamHosts: EventTeam = {
    colourDark: '#64b5f6',
    colourLight: '#1565c0',
    enableDutyBook: true,
    enableScheduling: true,
    id: 2,
    name: 'Hosts',
    slug: 'hosts',
    title: 'Hosts',
};

function makeVolunteer(id: number, firstName: string, name: string, teamId: number): EventVolunteer {
    return {
        availability: { exceptions: [], requestedTimeslotIds: [] },
        firstName,
        id,
        isLeader: false,
        name,
        participations: [ { roleId: 1, teamId } ],
    };
}

function makeFakeEventState(params: {
    assignments: EventShiftAssignment[];
    shifts: EventShift[];
    teams: EventTeam[];
    volunteers: EventVolunteer[];
}): EventState {
    const shiftById = new Map(params.shifts.map(s => [ s.id, s ]));
    const volunteerById = new Map(params.volunteers.map(v => [ v.id, v ]));

    return {
        shifts: {
            getPendingShiftOffers: (options?: { afterMs?: number; teamIds?: ReadonlySet<number> }) =>
                params.assignments
                    .filter(a =>
                        a.offerRequestedMs !== undefined &&
                        !a.available &&
                        (options?.afterMs === undefined || a.startMs > options.afterMs) &&
                        (!options?.teamIds || options.teamIds.has(a.teamId)))
                    .sort((lhs, rhs) => lhs.startMs - rhs.startMs),
            getShift: (shiftId: number) => shiftById.get(shiftId),
        },
        timeZone: 'Europe/Amsterdam',
        volunteers: {
            getVolunteer: (userId: number) => volunteerById.get(userId),
        },
    } as unknown as EventState;
}

function makeFakeAccess(leadTeams: EventTeam[]): VolunteerAccess {
    return {
        getLeadTeams: () => leadTeams,
        hasLeadTeams: () => leadTeams.length > 0,
    } as unknown as VolunteerAccess;
}

describe('selectOverviewShiftOffers', () => {
    const shifts: EventShift[] = [
        {
            categoryId: 1,
            categoryName: 'Patrol',
            countsContribution: true,
            excitement: 0.5,
            id: 10,
            isBackup: false,
            name: 'Steward Patrol',
            teamId: kTeamStewards.id,
        },
        {
            categoryId: 1,
            categoryName: 'Desk',
            countsContribution: true,
            excitement: 0.5,
            id: 11,
            isBackup: false,
            name: 'Info Desk',
            teamId: kTeamHosts.id,
        },
    ];

    it('returns undefined when the viewer leads no teams or no pending offers exist', () => {
        const eventState = makeFakeEventState({
            assignments: [
                {
                    available: false,
                    endMs: kNowMs + 3 * kHourMs,
                    id: 1,
                    offerRequestedMs: kNowMs - kHourMs,
                    shiftId: 10,
                    startMs: kNowMs + 2 * kHourMs,
                    teamId: kTeamStewards.id,
                    userId: 2,
                },
            ],
            shifts,
            teams: [ kTeamStewards ],
            volunteers: [ makeVolunteer(2, 'Emma', 'Emma Jansen', kTeamStewards.id) ],
        });

        expect(selectOverviewShiftOffers({
            eventState,
            nowMs: kNowMs,
            volunteers: makeFakeAccess([]),
        })).toBeUndefined();

        expect(selectOverviewShiftOffers({
            eventState,
            nowMs: kNowMs,
            volunteers: makeFakeAccess([ kTeamHosts ]),
        })).toBeUndefined();
    });

    it('selects future pending offers for lead teams and excludes approved or past ones', () => {
        const eventState = makeFakeEventState({
            assignments: [
                // Future pending offer in Stewards (lead team) -> INCLUDED
                {
                    available: false,
                    endMs: kNowMs + 4 * kHourMs,
                    id: 1,
                    offerRequestedMs: kNowMs - kHourMs,
                    shiftId: 10,
                    startMs: kNowMs + 2 * kHourMs,
                    teamId: kTeamStewards.id,
                    userId: 2,
                },
                // Approved offer (available: true) -> EXCLUDED
                {
                    available: true,
                    endMs: kNowMs + 5 * kHourMs,
                    id: 2,
                    offerRequestedMs: kNowMs - kHourMs,
                    shiftId: 10,
                    startMs: kNowMs + 3 * kHourMs,
                    teamId: kTeamStewards.id,
                    userId: 3,
                },
                // Past offer -> EXCLUDED
                {
                    available: false,
                    endMs: kNowMs,
                    id: 3,
                    offerRequestedMs: kNowMs - 2 * kHourMs,
                    shiftId: 10,
                    startMs: kNowMs - kHourMs,
                    teamId: kTeamStewards.id,
                    userId: 4,
                },
                // Future pending offer in Hosts (non-lead team) -> EXCLUDED
                {
                    available: false,
                    endMs: kNowMs + 4 * kHourMs,
                    id: 4,
                    offerRequestedMs: kNowMs - kHourMs,
                    shiftId: 11,
                    startMs: kNowMs + 2 * kHourMs,
                    teamId: kTeamHosts.id,
                    userId: 5,
                },
            ],
            shifts,
            teams: [ kTeamStewards, kTeamHosts ],
            volunteers: [
                makeVolunteer(2, 'Emma', 'Emma Jansen', kTeamStewards.id),
                makeVolunteer(3, 'Lucas', 'Lucas Bakker', kTeamStewards.id),
                makeVolunteer(4, 'Sophie', 'Sophie Visser', kTeamStewards.id),
                makeVolunteer(5, 'Noah', 'Noah De Vries', kTeamHosts.id),
            ],
        });

        const result = selectOverviewShiftOffers({
            eventState,
            nowMs: kNowMs,
            volunteers: makeFakeAccess([ kTeamStewards ]),
        });

        expect(result).toBeDefined();
        expect(result!.offers).toHaveLength(1);
        expect(result!.offers[0]).toMatchObject({
            assignmentId: 1,
            name: 'Emma Jansen',
            shiftName: 'Steward Patrol',
            teamSlug: 'stewards',
        });
        expect(result!.teams).toEqual([
            {
                colourDark: kTeamStewards.colourDark,
                colourLight: kTeamStewards.colourLight,
                count: 1,
                name: 'Stewards',
                slug: 'stewards',
            },
        ]);
    });
});
