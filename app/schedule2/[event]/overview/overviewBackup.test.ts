// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { VolunteerAccess } from '../lib/access';
import { VolunteerIndex } from '@lib/event/VolunteerIndex';
import { getOverviewBackup } from './overviewBackup';

function toEpochMs(iso: string): number {
    return Temporal.ZonedDateTime.from(iso).epochMilliseconds;
}

function buildTestEventState(assignments: {
    end: string;
    id: number;
    shiftId: number;
    start: string;
    teamId: number;
    userId: number;
}[]): EventState {
    const program = new ProgramIndex({
        activities: [],
        areas: [],
        locations: [],
        timeslots: [],
    });

    const shifts = new ShiftIndex(
        {
            shifts: [
                {
                    id: 1,
                    teamId: 1,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Backup Stewards',
                    excitement: 0.5,
                },
                {
                    id: 2,
                    teamId: 1,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Main Entrance',
                    excitement: 0.5,
                },
                {
                    id: 3,
                    teamId: 2,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Backup Crew',
                    excitement: 0.5,
                },
            ],
        },
        {
            assignments: assignments.map(assignment => ({
                endMs: toEpochMs(assignment.end),
                id: assignment.id,
                shiftId: assignment.shiftId,
                startMs: toEpochMs(assignment.start),
                teamId: assignment.teamId,
                userId: assignment.userId,
            })),
        },
        program);

    const volunteers = new VolunteerIndex(
        {
            roles: [
                { id: 1, name: 'Volunteer', order: 1, isLeader: false },
            ],
            teamVisibility: new Map([
                [ 1, new Set([ 1, 2 ]) ],
                [ 2, new Set([ 2 ]) ],
            ]),
            teams: [
                {
                    id: 1,
                    slug: 'stewards',
                    name: 'Stewards',
                    title: 'Steward',
                    colourLight: '#2e7d32',
                    colourDark: '#81c784',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
                {
                    id: 2,
                    slug: 'crew',
                    name: 'Crew',
                    title: 'Crew',
                    colourLight: '#d84315',
                    colourDark: '#ff8a65',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
            ],
        },
        {
            volunteers: [
                {
                    id: 101,
                    name: 'Anna de Vries',
                    firstName: 'Anna',
                    participations: [ { teamId: 1, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 102,
                    name: 'Bram Jansen',
                    firstName: 'Bram',
                    participations: [ { teamId: 1, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 103,
                    name: 'Chloe Bakker',
                    firstName: 'Chloe',
                    participations: [ { teamId: 1, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 201,
                    name: 'Lars Vermeer',
                    firstName: 'Lars',
                    participations: [ { teamId: 2, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 202,
                    name: 'Noah de Groot',
                    firstName: 'Noah',
                    participations: [ { teamId: 2, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
            ],
        },
        {
            boundaryHours: { beforeStart: 2, afterEnd: 0 },
            endTime: Temporal.ZonedDateTime.from('2026-06-07T20:00:00+02:00[Europe/Amsterdam]'),
            startTime: Temporal.ZonedDateTime.from('2026-06-05T08:00:00+02:00[Europe/Amsterdam]'),
            timeZone: 'Europe/Amsterdam',
        },
        program,
        shifts);

    return new EventState({
        eventId: 7,
        eventSlug: '2026',
        program,
        shifts,
        timeZone: 'Europe/Amsterdam',
        volunteers,
    });
}

describe('getOverviewBackup', () => {
    const now1558 = Temporal.ZonedDateTime.from('2026-06-06T15:58:00+02:00[Europe/Amsterdam]');

    it('returns undefined when no backup volunteers are currently active', () => {
        const eventState = buildTestEventState([
            {
                id: 1,
                shiftId: 2,  // Non-backup shift
                teamId: 1,
                userId: 101,
                start: '2026-06-06T14:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 2,
                shiftId: 1,  // Upcoming backup shift only
                teamId: 1,
                userId: 103,
                start: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T18:00:00+02:00[Europe/Amsterdam]',
            },
        ]);

        const volunteers = new VolunteerAccess(eventState, 101, new AccessControl({}), '2026');
        expect(getOverviewBackup({ currentTime: now1558, eventState, volunteers })).toBeUndefined();
    });

    it('collects active and upcoming backup volunteers across visible teams', () => {
        const eventState = buildTestEventState([
            {
                id: 1,
                shiftId: 1,
                teamId: 1,
                userId: 101,
                start: '2026-06-06T14:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 2,
                shiftId: 1,
                teamId: 1,
                userId: 102,
                start: '2026-06-06T15:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T17:30:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 3,
                shiftId: 1,
                teamId: 1,
                userId: 103,
                start: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T18:00:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 4,
                shiftId: 3,
                teamId: 2,
                userId: 201,
                start: '2026-06-06T15:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:30:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 5,
                shiftId: 3,
                teamId: 2,
                userId: 202,
                start: '2026-06-06T16:30:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T18:30:00+02:00[Europe/Amsterdam]',
            },
        ]);

        // Viewer 101 is in Stewards (team 1), which can see both Stewards and Crew.
        const volunteers = new VolunteerAccess(eventState, 101, new AccessControl({}), '2026');
        const result = getOverviewBackup({ currentTime: now1558, eventState, volunteers });

        expect(result).toBeDefined();
        expect(result?.teams.map(team => ({ count: team.count, name: team.name }))).toEqual([
            { count: 2, name: 'Stewards' },
            { count: 1, name: 'Crew' },
        ]);
        expect(result?.active.map(v => ({
            firstName: v.firstName,
            minutesRemaining: v.minutesRemaining,
            until: v.until,
        }))).toEqual([
            { firstName: 'Anna', minutesRemaining: 2, until: '16:00' },
            { firstName: 'Bram', minutesRemaining: 92, until: '17:30' },
            { firstName: 'Lars', minutesRemaining: 32, until: '16:30' },
        ]);
        expect(result?.upcoming.map(v => ({
            firstName: v.firstName,
            from: v.from,
            minutesUntil: v.minutesUntil,
            until: v.until,
        }))).toEqual([
            { firstName: 'Chloe', from: '16:00', minutesUntil: 2, until: '18:00' },
            { firstName: 'Noah', from: '16:30', minutesUntil: 32, until: '18:30' },
        ]);
    });

    it('respects team visibility isolation', () => {
        const eventState = buildTestEventState([
            {
                id: 1,
                shiftId: 1,
                teamId: 1,
                userId: 101,
                start: '2026-06-06T14:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 2,
                shiftId: 3,
                teamId: 2,
                userId: 201,
                start: '2026-06-06T15:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:30:00+02:00[Europe/Amsterdam]',
            },
        ]);

        // Viewer 201 is in Crew (team 2), which can only see Crew.
        const volunteers = new VolunteerAccess(eventState, 201, new AccessControl({}), '2026');
        const result = getOverviewBackup({ currentTime: now1558, eventState, volunteers });

        expect(result?.teams.map(team => team.name)).toEqual([ 'Crew' ]);
        expect(result?.active.map(v => v.firstName)).toEqual([ 'Lars' ]);
    });

    it('merges contiguous back-to-back backup shifts for an active volunteer', () => {
        const eventState = buildTestEventState([
            {
                id: 1,
                shiftId: 1,
                teamId: 1,
                userId: 101,
                start: '2026-06-06T14:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
            },
            {
                id: 2,
                shiftId: 1,
                teamId: 1,
                userId: 101,
                start: '2026-06-06T16:00:00+02:00[Europe/Amsterdam]',
                end: '2026-06-06T18:00:00+02:00[Europe/Amsterdam]',
            },
        ]);

        const volunteers = new VolunteerAccess(eventState, 101, new AccessControl({}), '2026');
        const result = getOverviewBackup({ currentTime: now1558, eventState, volunteers });

        expect(result?.active).toHaveLength(1);
        expect(result?.active[0].until).toBe('18:00');
        expect(result?.active[0].minutesRemaining).toBe(122);
        expect(result?.upcoming).toEqual([]);
    });
});
