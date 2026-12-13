// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { describe, expect, it } from 'vitest';

import type { EventShift, EventShiftAssignment, EventState, EventTeam, EventVolunteer }
    from '@lib/event';
import type { VolunteerAccess } from '../lib/access';
import { selectOverviewUnseenShifts } from './OverviewUnseenShiftsSelector';

const kMinuteMs = 60 * 1000;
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
        phoneNumber: '+31612345678',
    };
}

function makeFakeEventState(params: {
    assignments: EventShiftAssignment[];
    shifts: EventShift[];
    teams: EventTeam[];
    volunteers: EventVolunteer[];
}): EventState {
    const byId = new Map(params.volunteers.map(v => [ v.id, v ]));

    return {
        shifts: {
            getAssignmentsForShift: (shiftId: number) =>
                params.assignments.filter(a => a.shiftId === shiftId),
            getShifts: ({ teamId }: { teamId?: number } = {}) =>
                teamId === undefined
                    ? params.shifts
                    : params.shifts.filter(s => s.teamId === teamId),
        },
        volunteers: {
            getTeams: () => params.teams,
            getVolunteer: (userId: number) => byId.get(userId),
        },
    } as unknown as EventState;
}

function makeFakeAccess(leadTeamIds: number[]): VolunteerAccess {
    const leadSet = new Set(leadTeamIds);

    return {
        hasLeadTeams: () => leadSet.size > 0,
        isMemberTeam: (teamId: number) => teamId === kTeamStewards.id,
        isTeamLead: (teamId: number) => leadSet.has(teamId),
        queryVolunteer: () => ({ canViewPhoneNumber: true }),
    } as unknown as VolunteerAccess;
}

describe('selectOverviewUnseenShifts', () => {
    const baseShifts: EventShift[] = [
        {
            categoryId: 1,
            categoryName: 'Regular',
            countsContribution: true,
            excitement: 0,
            id: 10,
            isBackup: false,
            name: 'Main Stage Entrance',
            teamId: kTeamStewards.id,
        },
        {
            categoryId: 2,
            categoryName: 'Break',
            countsContribution: false,
            excitement: 0,
            id: 11,
            isBackup: false,
            name: 'Dinner Break',
            teamId: kTeamStewards.id,
        },
        {
            categoryId: 1,
            categoryName: 'Regular',
            countsContribution: true,
            excitement: 0,
            id: 12,
            isBackup: false,
            name: 'Info Desk',
            teamId: kTeamHosts.id,
        },
    ];

    it('returns undefined for non-leads or when threshold is disabled (0)', () => {
        const eventState = makeFakeEventState({
            assignments: [
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 1,
                    shiftId: 10,
                    startMs: kNowMs + 15 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 2,
                },
            ],
            shifts: baseShifts,
            teams: [ kTeamStewards ],
            volunteers: [ makeVolunteer(2, 'Emma', 'Emma Jansen', kTeamStewards.id) ],
        });

        expect(selectOverviewUnseenShifts({
            eventState,
            lastSeenByUser: new Map(),
            nowMs: kNowMs,
            thresholdHours: 24,
            viewerUserId: 1,
            volunteers: makeFakeAccess([]),
        })).toBeUndefined();

        expect(selectOverviewUnseenShifts({
            eventState,
            lastSeenByUser: new Map(),
            nowMs: kNowMs,
            thresholdHours: 0,
            viewerUserId: 1,
            volunteers: makeFakeAccess([ kTeamStewards.id ]),
        })).toBeUndefined();
    });

    it('flags only unseen volunteers with contribution shifts within 30 minutes in lead teams', () => {
        const eventState = makeFakeEventState({
            assignments: [
                // Emma: unseen, starts in 12m -> FLAGGED
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 1,
                    shiftId: 10,
                    startMs: kNowMs + 12 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 2,
                },
                // Lucas: seen 26h ago (> 24h), starts in 25m -> FLAGGED
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 2,
                    shiftId: 10,
                    startMs: kNowMs + 25 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 3,
                },
                // Sophie: seen 2h ago (< 24h), starts in 10m -> NOT flagged
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 3,
                    shiftId: 10,
                    startMs: kNowMs + 10 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 4,
                },
                // Noah: unseen, starts in 35m (> 30m) -> NOT flagged
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 4,
                    shiftId: 10,
                    startMs: kNowMs + 35 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 5,
                },
                // Mila: unseen, non-contribution shift in 10m -> NOT flagged
                {
                    endMs: kNowMs + kHourMs,
                    id: 5,
                    shiftId: 11,
                    startMs: kNowMs + 10 * kMinuteMs,
                    teamId: kTeamStewards.id,
                    userId: 6,
                },
                // Liam: unseen, contribution shift in Hosts (viewer is not Hosts lead) -> NOT flagged
                {
                    endMs: kNowMs + 2 * kHourMs,
                    id: 6,
                    shiftId: 12,
                    startMs: kNowMs + 10 * kMinuteMs,
                    teamId: kTeamHosts.id,
                    userId: 7,
                },
            ],
            shifts: baseShifts,
            teams: [ kTeamStewards, kTeamHosts ],
            volunteers: [
                makeVolunteer(2, 'Emma', 'Emma Jansen', kTeamStewards.id),
                makeVolunteer(3, 'Lucas', 'Lucas Vermeer', kTeamStewards.id),
                makeVolunteer(4, 'Sophie', 'Sophie de Vries', kTeamStewards.id),
                makeVolunteer(5, 'Noah', 'Noah Bakker', kTeamStewards.id),
                makeVolunteer(6, 'Mila', 'Mila Visser', kTeamStewards.id),
                makeVolunteer(7, 'Liam', 'Liam Smit', kTeamHosts.id),
            ],
        });

        const result = selectOverviewUnseenShifts({
            eventState,
            lastSeenByUser: new Map([
                [ 3, kNowMs - 26 * kHourMs ],
                [ 4, kNowMs - 2 * kHourMs ],
            ]),
            nowMs: kNowMs,
            thresholdHours: 24,
            viewerUserId: 1,
            volunteers: makeFakeAccess([ kTeamStewards.id ]),
        });

        expect(result).toBeDefined();
        expect(result!.volunteers.map(v => ({
            firstName: v.firstName,
            lastSeenLabel: v.lastSeenLabel,
            minutesUntil: v.minutesUntil,
            shiftName: v.shiftName,
        }))).toEqual([
            {
                firstName: 'Emma',
                lastSeenLabel: 'Not seen yet',
                minutesUntil: 12,
                shiftName: 'Main Stage Entrance',
            },
            {
                firstName: 'Lucas',
                lastSeenLabel: 'Last seen 1d ago',
                minutesUntil: 25,
                shiftName: 'Main Stage Entrance',
            },
        ]);
        expect(result!.teams).toEqual([
            {
                colourDark: kTeamStewards.colourDark,
                colourLight: kTeamStewards.colourLight,
                count: 2,
                name: 'Stewards',
                slug: 'stewards',
            },
        ]);
    });
});
