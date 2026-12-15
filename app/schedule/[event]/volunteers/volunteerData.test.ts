// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import { AccessControl } from '@lib/auth/access';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { VolunteerIndex } from '@lib/event/VolunteerIndex';
import { getVolunteerSchedule } from './volunteerScheduleData';
import { getVolunteerTeamDetail, getVolunteerTeams } from './volunteerTeamData';

import { kActivityType } from '@lib/database';
import { kInternalActivityOffset } from '@lib/event';

const mockGetEventState = vi.fn();
const mockGetFavouritedActivityIds = vi.fn();
const mockReadSetting = vi.fn();

vi.mock('@lib/Settings', () => ({
    readSetting: (...args: unknown[]) => mockReadSetting(...args),
    readSettings: async (settings: string[]) => {
        const result: Record<string, unknown> = {};
        for (const setting of settings) {
            result[setting] = setting === 'schedule-shift-offer-approval-cutoff-minutes'
                ? 30
                : await mockReadSetting(setting);
        }
        return result;
    },
}));

vi.mock('@lib/event', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/event')>();
    return {
        ...actual,
        getEventState: (...args: unknown[]) => mockGetEventState(...args),
    };
});

vi.mock('../lib/favourites', () => ({
    getFavouritedActivityIds: (...args: unknown[]) => mockGetFavouritedActivityIds(...args),
}));

function buildMockEvent(): CachedEvent {
    return {
        id: 7,
        slug: '2026',
        name: 'AnimeCon 2026',
        shortName: 'AnimeCon 2026',
        startTime: Temporal.ZonedDateTime.from('2026-06-05T08:00:00Z[UTC]'),
        endTime: Temporal.ZonedDateTime.from('2026-06-07T20:00:00Z[UTC]'),
        timeZone: 'Europe/Amsterdam',
        flags: {
            enableHotel: false,
            enableRefunds: false,
            enableTraining: false,
        },
    } as CachedEvent;
}

function buildMockEventState(event: CachedEvent): EventState {
    const t12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
        .epochMilliseconds;
    const t15 = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
        .epochMilliseconds;

    const program = new ProgramIndex({
        areas: [
            { id: 1, name: 'Main Building', type: kActivityType.Program },
        ],
        locations: [
            { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
        ],
        activities: [],
        timeslots: [],
    });

    const shifts = new ShiftIndex(
        {
            shifts: [
                {
                    id: 50,
                    teamId: 2,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Lounge Support',
                    excitement: 0.5,
                    locationId: 10,
                },
                {
                    id: 51,
                    teamId: 1,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Backup',
                    excitement: 0.5,
                    locationId: 10,
                },
                {
                    id: 60,
                    teamId: 3,
                    categoryId: 1,
                    categoryName: 'General',
                    countsContribution: true,
                    name: 'Stewards Post',
                    excitement: 0.5,
                    locationId: 10,
                },
            ],
        },
        {
            assignments: [
                // Viewer (user 10, Crew Care): active on Lounge Support
                { id: 100, shiftId: 50, userId: 10, startMs: t12, endMs: t15 },
                // Multi-team volunteer (user 20, Crew + Stewards):
                //   Active on Crew Backup (visible)
                { id: 200, shiftId: 51, userId: 20, startMs: t12, endMs: t15 },
                // Multi-team volunteer (user 21, Crew + Stewards):
                //   Active ONLY on a hidden Stewards shift (must appear off-shift on Crew roster)
                { id: 201, shiftId: 60, userId: 21, startMs: t12, endMs: t15 },
                // Single-team Crew volunteer (user 22) borrowed onto a Stewards shift (visible)
                { id: 202, shiftId: 60, userId: 22, startMs: t12, endMs: t15 },
            ],
        },
        program);

    const volunteers = new VolunteerIndex(
        {
            teams: [
                {
                    id: 1,
                    slug: 'crew',
                    name: 'Crew',
                    title: 'Crew',
                    colourLight: '#f57c00',
                    colourDark: '#f57c00',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
                {
                    id: 2,
                    slug: 'crew-care',
                    name: 'Crew Care',
                    title: 'Crew Care',
                    colourLight: '#c2185b',
                    colourDark: '#c2185b',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
                {
                    id: 3,
                    slug: 'stewards',
                    name: 'Stewards',
                    title: 'Stewards',
                    colourLight: '#689f38',
                    colourDark: '#689f38',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
                {
                    id: 4,
                    slug: 'empty-team',
                    name: 'Empty Team',
                    title: 'Empty Team',
                    colourLight: '#0288d1',
                    colourDark: '#0288d1',
                    enableDutyBook: false,
                    enableScheduling: true,
                },
            ],
            roles: [
                { id: 1, name: 'Volunteer', order: 1, isLeader: false },
                { id: 2, name: 'Senior', order: 2, isLeader: true },
            ],
            teamVisibility: new Map([
                [ 2, new Set([ 1, 4 ]) ],  // Crew Care -> Crew, Empty Team
            ]),
        },
        {
            volunteers: [
                {
                    id: 10,
                    name: 'John Care',
                    firstName: 'John',
                    participations: [ { teamId: 2, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 20,
                    name: 'Alice Backup',
                    firstName: 'Alice',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 3, roleId: 2 },
                    ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 21,
                    name: 'Bob Multi',
                    firstName: 'Bob',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 3, roleId: 1 },
                    ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 22,
                    name: 'Clara Borrowed',
                    firstName: 'Clara',
                    participations: [ { teamId: 1, roleId: 2 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
                {
                    id: 30,
                    name: 'Steward Only',
                    firstName: 'Steward',
                    participations: [ { teamId: 3, roleId: 1 } ],
                    availability: { exceptions: [], requestedTimeslotIds: [] },
                },
            ],
        },
        {
            startTime: event.startTime,
            endTime: event.endTime,
            timeZone: event.timeZone,
            boundaryHours: { beforeStart: 2, afterEnd: 0 },
        },
        program,
        shifts);

    return new EventState({
        eventId: event.id,
        eventSlug: event.slug,
        timeZone: event.timeZone,
        program,
        shifts,
        volunteers,
    });
}

describe('volunteerData', () => {
    const currentTime = Temporal.ZonedDateTime.from('2026-06-06T13:00:00+02:00[Europe/Amsterdam]');

    beforeEach(() => {
        mockGetEventState.mockReset();
        mockReadSetting.mockReset();
        mockReadSetting.mockResolvedValue(false);
    });

    it('lists visible non-empty teams with active counts filtered by shift access', async () => {
        const event = buildMockEvent();
        mockGetEventState.mockResolvedValue(buildMockEventState(event));

        const teams = await getVolunteerTeams({
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        });

        // Crew Care (own) and Crew (standing visibility) appear; Stewards (hidden) and Empty Team
        // (0 volunteers) are excluded. Bob's hidden Stewards shift does not count in Crew active.
        expect(teams).toMatchObject([
            {
                activeCount: 2,
                activeFirstNames: [ 'Alice', 'Clara' ],
                isUserTeam: false,
                slug: 'crew',
                totalCount: 3,
            },
            {
                activeCount: 1,
                activeFirstNames: [ 'John' ],
                isUserTeam: true,
                slug: 'crew-care',
                totalCount: 1,
            },
        ]);
    });

    it('enforces team visibility and multi-team shift isolation on team rosters', async () => {
        const event = buildMockEvent();
        mockGetEventState.mockResolvedValue(buildMockEventState(event));

        const context = {
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        };

        const crew = await getVolunteerTeamDetail(context, 'crew');
        expect(crew?.volunteers.map(v => ({
            activeShift: v.activeShift,
            id: v.id,
            isBackup: v.isBackup,
            roleLeader: v.roleLeader,
        }))).toEqual([
            { activeShift: 'Backup', id: 20, isBackup: true, roleLeader: undefined },
            { activeShift: undefined, id: 21, isBackup: undefined, roleLeader: undefined },
            { activeShift: 'Stewards Post', id: 22, isBackup: undefined, roleLeader: true },
        ]);

        // Hidden team returns undefined (page renders 404).
        expect(await getVolunteerTeamDetail(context, 'stewards')).toBeUndefined();
    });

    it('grants privileged team access via volunteers.participation:read', async () => {
        const event = buildMockEvent();
        mockGetEventState.mockResolvedValue(buildMockEventState(event));

        const context = {
            access: new AccessControl({
                grants: [
                    {
                        permission: 'volunteers.participation:read',
                        event: '2026',
                        team: 'stewards',
                    },
                ],
            }),
            currentTime,
            event,
            user: { id: 999 },  // non-participating staff
        };

        const teams = await getVolunteerTeams(context);
        expect(teams.map(team => team.slug)).toEqual([ 'stewards' ]);
        expect(teams[0].isUserTeam).toBe(false);

        const stewards = await getVolunteerTeamDetail(context, 'stewards');
        expect(stewards?.volunteers.map(v => v.id)).toEqual([ 20, 21, 30 ]);
    });

    it('returns self schedule with shifts and favourited program events grouped by day', async () => {
        const event = buildMockEvent();
        const fri14 = Temporal.ZonedDateTime.from('2026-06-05T14:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const fri16 = Temporal.ZonedDateTime.from('2026-06-05T16:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const sat12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const sat15 = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const sat16 = Temporal.ZonedDateTime.from('2026-06-06T16:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const sat17 = Temporal.ZonedDateTime.from('2026-06-06T17:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities: [
                {
                    id: 500,
                    title: 'Opening Ceremony',
                    type: kActivityType.Program,
                    visible: true,
                },
                {
                    id: 501,
                    title: 'Internal Briefing',
                    type: kActivityType.Internal,
                    visible: false,
                },
                {
                    id: 502,
                    title: 'Unscheduled Internal',
                    type: kActivityType.Internal,
                    visible: false,
                },
            ],
            timeslots: [
                { id: 900, activityId: 500, locationId: 10, startMs: sat16, endMs: sat17 },
            ],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 50,
                        teamId: 2,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Opening Crowd Control',
                        excitement: 0.5,
                        activityId: 500,
                    },
                    {
                        id: 51,
                        teamId: 2,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Crew Briefing',
                        excitement: 0.5,
                        activityId: 501,
                    },
                    {
                        id: 52,
                        teamId: 2,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Info Desk',
                        excitement: 0.5,
                        locationId: 10,
                    },
                ],
            },
            {
                assignments: [
                    { id: 100, shiftId: 50, userId: 10, startMs: fri14, endMs: fri16 },
                    { id: 101, shiftId: 51, userId: 10, startMs: sat12, endMs: sat15 },
                    { id: 102, shiftId: 52, userId: 10, startMs: sat15, endMs: sat16 },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 2,
                        slug: 'crew-care',
                        name: 'Crew Care',
                        title: 'Crew Care',
                        colourLight: '#c2185b',
                        colourDark: '#c2185b',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Volunteer', order: 1, isLeader: false } ],
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'John Viewer',
                        firstName: 'John',
                        participations: [ { teamId: 2, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 2 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set([ 500, 502 ]));

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        }, 10);

        expect(schedule).toBeDefined();
        expect(schedule?.canEditAvatar).toBe(true);
        expect(schedule?.isSelf).toBe(true);
        expect(schedule?.hasShifts).toBe(true);
        expect(schedule?.hasFavourites).toBe(true);

        // Saturday (active/upcoming) is sorted before Friday (past).
        expect(schedule?.days.map(day => ({
            isPast: day.isPast,
            label: day.label,
            entries: day.entries.map(entry => ({
                activityId: entry.activityId,
                state: entry.state,
                title: entry.title,
                type: entry.type,
            })),
        }))).toEqual([
            {
                isPast: false,
                label: 'Saturday',
                entries: [
                    {
                        // Scheduled internal activity is surfaced on the program and linkable.
                        activityId: 501,
                        state: 'active',
                        title: 'Crew Briefing',
                        type: 'shift',
                    },
                    {
                        // Unlinked shift synthesises a deterministic program activity ID.
                        activityId: kInternalActivityOffset + 52,
                        state: 'default',
                        title: 'Info Desk',
                        type: 'shift',
                    },
                    {
                        activityId: 500,
                        state: 'default',
                        title: 'Opening Ceremony',
                        type: 'favourite',
                    },
                ],
            },
            {
                isPast: true,
                label: 'Friday',
                entries: [
                    {
                        activityId: 500,
                        state: 'past',
                        title: 'Opening Crowd Control',
                        type: 'shift',
                    },
                ],
            },
        ]);
    });

    it('enforces visibility and multi-team shift isolation on volunteer schedules', async () => {
        const event = buildMockEvent();
        mockGetEventState.mockResolvedValue(buildMockEventState(event));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());

        const context = {
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        };

        // Bob Multi (Crew + Stewards): visible via Crew, but his hidden Stewards shift is omitted.
        const bobSchedule = await getVolunteerSchedule(context, 21);
        expect(bobSchedule?.accessLevel).toBe('full');
        expect(bobSchedule?.canEditAvatar).toBe(false);
        expect(bobSchedule?.isSelf).toBe(false);
        expect(bobSchedule?.hasShifts).toBe(false);
        expect(bobSchedule?.subtitle).toBe('Volunteer · Crew');

        // Hidden Stewards-only volunteer returns undefined (non-enumeration).
        expect(await getVolunteerSchedule(context, 30)).toBeUndefined();

        // Phone number visibility: regular volunteer cannot see another non-leader's phone number,
        // but can see a visible leader's phone number.
        const eventWithPhones = buildMockEventState(event);
        const bob = eventWithPhones.volunteers.getVolunteer(21) as { phoneNumber?: string };
        const clara = eventWithPhones.volunteers.getVolunteer(22) as { phoneNumber?: string };
        bob.phoneNumber = '+31611111111';
        clara.phoneNumber = '+31622222222';
        mockGetEventState.mockResolvedValue(eventWithPhones);

        expect((await getVolunteerSchedule(context, 21))?.phoneNumber).toBeUndefined();
        expect((await getVolunteerSchedule(context, 22))?.phoneNumber).toBe('+31622222222');
    });

    it('resolves shift location, cross-team colleagues, and post-shift coverage', async () => {
        const event = buildMockEvent();
        const t12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t13 = Temporal.ZonedDateTime.from('2026-06-06T13:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t14 = Temporal.ZonedDateTime.from('2026-06-06T14:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t15 = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t16 = Temporal.ZonedDateTime.from('2026-06-06T16:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t18 = Temporal.ZonedDateTime.from('2026-06-06T18:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [ { id: 1, name: 'Bakkerij 1', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities: [
                { id: 500, title: 'Heat Blasters', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                { id: 900, activityId: 500, locationId: 10, startMs: t12, endMs: t18 },
            ],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 50,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Heat Blasters',
                        excitement: 0.5,
                        activityId: 500,
                    },
                    {
                        id: 60,
                        teamId: 2,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Heat Blasters (A/V)',
                        excitement: 0.5,
                        activityId: 500,
                    },
                ],
            },
            {
                assignments: [
                    // Subject (user 10, Stewards): 12:00–14:00
                    { id: 100, shiftId: 50, userId: 10, startMs: t12, endMs: t14 },
                    // Same-team colleague staying past 14:00 (12:00–15:00): in both colleagues & after
                    { id: 101, shiftId: 50, userId: 20, startMs: t12, endMs: t15 },
                    // Cross-team colleague (A/V, 13:00–14:00): joins partway through, in colleagues only
                    { id: 102, shiftId: 60, userId: 30, startMs: t13, endMs: t14 },
                    // Incoming relief starting at 14:00 (14:00–16:00): in after only
                    { id: 103, shiftId: 50, userId: 21, startMs: t14, endMs: t16 },
                    // Later shift starting at 15:00 (gap after 14:00): excluded from both
                    { id: 104, shiftId: 50, userId: 22, startMs: t15, endMs: t18 },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 1,
                        slug: 'stewards',
                        name: 'Stewards',
                        title: 'Stewards',
                        colourLight: '#8bc34a',
                        colourDark: '#8bc34a',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                    {
                        id: 2,
                        slug: 'av',
                        name: 'Audio & Video',
                        title: 'Audio & Video',
                        colourLight: '#42a5f5',
                        colourDark: '#42a5f5',
                        enableDutyBook: false,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Volunteer', order: 1, isLeader: false } ],
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'Peter Viewer',
                        firstName: 'Peter',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 20,
                        name: 'Tom Staying',
                        firstName: 'Tom',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 21,
                        name: 'Joris Relief',
                        firstName: 'Joris',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 22,
                        name: 'Later Person',
                        firstName: 'Later',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 30,
                        name: 'Elena CrossTeam',
                        firstName: 'Elena',
                        participations: [ { teamId: 2, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 2 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        }, 10);

        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.shiftDetails : undefined).toMatchObject({
            after: [
                { id: 21, isCrossTeam: false, until: '16:00' },
                { id: 20, isCrossTeam: false, until: '15:00' },
            ],
            colleagues: [
                { from: undefined, id: 20, isCrossTeam: false, until: undefined },
                { from: '13:00', id: 30, isCrossTeam: true, until: undefined },
            ],
            location: { id: 10 },
        });
    });

    it('uses the volunteer’s own team for colleague colour and cross-team status', async () => {
        const event = buildMockEvent();
        const t10 = Temporal.ZonedDateTime.from('2026-06-06T10:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t11 = Temporal.ZonedDateTime.from('2026-06-06T11:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [],
            locations: [],
            activities: [],
            timeslots: [],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 50,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Host Patrol',
                        excitement: 0.5,
                    },
                ],
            },
            {
                assignments: [
                    // Subject (Host) on Host Patrol
                    { id: 100, shiftId: 50, userId: 10, startMs: t10, endMs: t11 },
                    // Steward assigned to the Hosts shift
                    { id: 101, shiftId: 50, userId: 20, startMs: t10, endMs: t11 },
                    // Multi-team volunteer (Stewards + Hosts) on the Hosts shift -> falls back to Hosts
                    { id: 102, shiftId: 50, userId: 30, startMs: t10, endMs: t11 },
                    // Multi-team volunteer (Stewards + A/V) on the Hosts shift -> uses first team (Stewards)
                    { id: 103, shiftId: 50, userId: 40, startMs: t10, endMs: t11 },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 1,
                        slug: 'hosts',
                        name: 'Hosts',
                        title: 'Hosts',
                        colourLight: '#c2185b',
                        colourDark: '#c2185b',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                    {
                        id: 2,
                        slug: 'stewards',
                        name: 'Stewards',
                        title: 'Stewards',
                        colourLight: '#8bc34a',
                        colourDark: '#8bc34a',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                    {
                        id: 3,
                        slug: 'av',
                        name: 'Audio & Video',
                        title: 'Audio & Video',
                        colourLight: '#42a5f5',
                        colourDark: '#42a5f5',
                        enableDutyBook: false,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Volunteer', order: 1, isLeader: false } ],
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'Daniel Host',
                        firstName: 'Daniel',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 20,
                        name: 'Hanan Steward',
                        firstName: 'Hanan',
                        participations: [ { teamId: 2, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 30,
                        name: 'Alex MultiHost',
                        firstName: 'Alex',
                        participations: [
                            { teamId: 2, roleId: 1 },
                            { teamId: 1, roleId: 1 },
                        ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 40,
                        name: 'Sam MultiOther',
                        firstName: 'Sam',
                        participations: [
                            { teamId: 2, roleId: 1 },
                            { teamId: 3, roleId: 1 },
                        ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 2 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        }, 10);

        const entry = schedule?.days[0]?.entries[0];
        expect(entry?.type === 'shift' ? entry.shiftDetails.colleagues : undefined).toMatchObject([
            { id: 30, isCrossTeam: false, teamColour: '#c2185b', teamName: 'Hosts' },
            { id: 20, isCrossTeam: true, teamColour: '#8bc34a', teamName: 'Stewards' },
            { id: 40, isCrossTeam: true, teamColour: '#8bc34a', teamName: 'Stewards' },
        ]);
    });

    it('projects team-scoped volunteer notes based on read and update permissions', async () => {
        const event = buildMockEvent();
        const eventState = buildMockEventState(event);

        // Attach notes to Alice (multi-team: Crew + Stewards).
        const alice = eventState.volunteers.getVolunteer(20)!;
        (alice.participations[0] as { notes?: string }).notes = '  Has venue keys  ';
        (alice.participations[1] as { notes?: string }).notes = 'BHV certified';

        mockGetEventState.mockResolvedValue(eventState);
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());

        // Regular volunteer without participation permissions sees no notes.
        const regularView = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime,
            event,
            user: { id: 10 },
        }, 20);
        expect(regularView?.notes).toEqual([]);

        // Viewer with Crew read+update and Stewards read-only sees both, ordered alphabetically.
        const mixedView = await getVolunteerSchedule({
            access: new AccessControl({
                grants: [
                    { permission: 'volunteers.participation:read', event: '2026', team: 'crew' },
                    { permission: 'volunteers.participation:update', event: '2026', team: 'crew' },
                    { permission: 'volunteers.participation:read', event: '2026', team: 'stewards' },
                ],
            }),
            currentTime,
            event,
            user: { id: 999 },
        }, 20);
        expect(mixedView?.notes).toMatchObject([
            { canEdit: true, notes: 'Has venue keys', teamSlug: 'crew' },
            { canEdit: false, notes: 'BHV certified', teamSlug: 'stewards' },
        ]);
    });

    it('does not leak hidden team names on borrowed shift colleague rows', async () => {
        const event = buildMockEvent();
        const t12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t14 = Temporal.ZonedDateTime.from('2026-06-06T14:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [],
            locations: [],
            activities: [],
            timeslots: [],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 80,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Shared Briefing',
                        excitement: 0.5,
                    },
                ],
            },
            {
                assignments: [
                    { id: 800, shiftId: 80, userId: 10, startMs: t12, endMs: t14 },
                    { id: 801, shiftId: 80, userId: 20, startMs: t12, endMs: t14 },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 1,
                        slug: 'crew',
                        name: 'Crew',
                        title: 'Crew',
                        colourLight: '#f57c00',
                        colourDark: '#f57c00',
                        enableDutyBook: false,
                        enableScheduling: true,
                    },
                    {
                        id: 2,
                        slug: 'crew-care',
                        name: 'Crew Care',
                        title: 'Crew Care',
                        colourLight: '#c2185b',
                        colourDark: '#c2185b',
                        enableDutyBook: false,
                        enableScheduling: true,
                    },
                    {
                        id: 3,
                        slug: 'secret-team',
                        name: 'Secret Team',
                        title: 'Secret Team',
                        colourLight: '#689f38',
                        colourDark: '#689f38',
                        enableDutyBook: false,
                        enableScheduling: true,
                    },
                ],
                roles: [
                    { id: 1, name: 'Volunteer', order: 1, isLeader: false },
                ],
                teamVisibility: new Map([
                    [ 1, new Set([ 2 ]) ],  // Crew -> Crew Care (Secret Team is hidden)
                ]),
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'Viewer Crew',
                        firstName: 'Viewer',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                    {
                        id: 20,
                        name: 'Borrowed Colleague',
                        firstName: 'Borrowed',
                        // First participation is in a hidden team; second is in a visible team.
                        participations: [
                            { teamId: 3, roleId: 1 },
                            { teamId: 2, roleId: 1 },
                        ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 0 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime: Temporal.ZonedDateTime.from('2026-06-06T12:30:00+02:00[Europe/Amsterdam]'),
            event,
            user: { id: 10 },
        }, 10);

        const entry = schedule?.days[0]?.entries[0];
        const colleagues = entry?.type === 'shift' ? entry.shiftDetails.colleagues : [];
        expect(colleagues).toHaveLength(1);
        expect(colleagues[0].teamName).toBe('Crew Care');
        expect(colleagues[0].teamColour).toBe('#c2185b');
    });

    it('projects canOffer and offerStatus onto future self shifts when enabled', async () => {
        const event = buildMockEvent();
        const t12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t14 = Temporal.ZonedDateTime.from('2026-06-06T14:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t15 = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t16 = Temporal.ZonedDateTime.from('2026-06-06T16:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t17 = Temporal.ZonedDateTime.from('2026-06-06T17:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Desk', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Desk Duty', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                { id: 1000, activityId: 100, locationId: 10, startMs: t12, endMs: t17 },
            ],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 1,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'Crew',
                        countsContribution: true,
                        name: 'Desk Shift',
                        excitement: 0.5,
                        activityId: 100,
                    },
                ],
            },
            {
                assignments: [
                    // Active shift: cannot offer
                    { id: 500, shiftId: 1, userId: 10, startMs: t12, endMs: t14 },
                    // Future normal shift: canOffer = true, offerStatus = undefined
                    { id: 501, shiftId: 1, userId: 10, startMs: t14, endMs: t15 },
                    // Future pending offer
                    { id: 502, shiftId: 1, userId: 10, available: false,
                        offerRequestedMs: t12, startMs: t15, endMs: t16 },
                    // Future approved offer
                    { id: 503, shiftId: 1, userId: 10, available: true,
                        startMs: t16, endMs: t17 },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 1,
                        slug: 'crew',
                        name: 'Crew',
                        title: 'Crew',
                        colourLight: '#1976d2',
                        colourDark: '#90caf9',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Volunteer', order: 0, isLeader: false } ],
                teamVisibility: new Map(),
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'John Crew',
                        firstName: 'John',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 0 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());
        mockReadSetting.mockResolvedValue(true);

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime: Temporal.ZonedDateTime.from('2026-06-06T12:30:00+02:00[Europe/Amsterdam]'),
            event,
            user: { id: 10 },
        }, 10);

        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({
            id: e.assignmentId,
            canOffer: e.canOffer,
            offerStatus: e.offerStatus,
        }))).toEqual([
            { id: 500, canOffer: false, offerStatus: undefined },
            { id: 501, canOffer: true, offerStatus: undefined },
            { id: 502, canOffer: true, offerStatus: 'pending' },
            { id: 503, canOffer: true, offerStatus: 'approved' },
        ]);
        expect(entries[1]?.fullTime).toContain('14:00');
    });

    it('sets hideNoRelief for self-continuing shifts and backup shifts', async () => {
        const event = buildMockEvent();
        const t10 = Temporal.ZonedDateTime.from('2026-06-06T10:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t12 = Temporal.ZonedDateTime.from('2026-06-06T12:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t14 = Temporal.ZonedDateTime.from('2026-06-06T14:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t15 = Temporal.ZonedDateTime.from('2026-06-06T15:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;
        const t16 = Temporal.ZonedDateTime.from('2026-06-06T16:00:00+02:00[Europe/Amsterdam]')
            .epochMilliseconds;

        const program = new ProgramIndex({
            areas: [],
            locations: [],
            activities: [],
            timeslots: [],
        });

        const shifts = new ShiftIndex(
            {
                shifts: [
                    {
                        id: 50,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'Steward',
                        countsContribution: true,
                        name: 'Main Stage',
                        excitement: 0.5,
                    },
                    {
                        id: 51,
                        teamId: 1,
                        categoryId: 2,
                        categoryName: 'Backup',
                        countsContribution: true,
                        name: 'Backup',
                        excitement: 0.5,
                    },
                ],
            },
            {
                assignments: [
                    { id: 600, shiftId: 50, userId: 10, startMs: t10, endMs: t12, available: false },
                    { id: 601, shiftId: 50, userId: 10, startMs: t12, endMs: t14, available: false },
                    { id: 602, shiftId: 51, userId: 10, startMs: t15, endMs: t16, available: false },
                ],
            },
            program);

        const volunteers = new VolunteerIndex(
            {
                teams: [
                    {
                        id: 1,
                        slug: 'crew',
                        name: 'Crew',
                        title: 'Crew',
                        colourLight: '#1976d2',
                        colourDark: '#90caf9',
                        enableDutyBook: true,
                        enableScheduling: true,
                    },
                ],
                roles: [ { id: 1, name: 'Volunteer', order: 0, isLeader: false } ],
                teamVisibility: new Map(),
            },
            {
                volunteers: [
                    {
                        id: 10,
                        name: 'John Crew',
                        firstName: 'John',
                        participations: [ { teamId: 1, roleId: 1 } ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: event.startTime,
                endTime: event.endTime,
                timeZone: event.timeZone,
                boundaryHours: { beforeStart: 2, afterEnd: 0 },
            },
            program,
            shifts);

        mockGetEventState.mockResolvedValue(new EventState({
            eventId: event.id,
            eventSlug: event.slug,
            timeZone: event.timeZone,
            program,
            shifts,
            volunteers,
        }));
        mockGetFavouritedActivityIds.mockResolvedValue(new Set());
        mockReadSetting.mockResolvedValue(true);

        const schedule = await getVolunteerSchedule({
            access: new AccessControl({}),
            currentTime: Temporal.ZonedDateTime.from('2026-06-06T09:00:00+02:00[Europe/Amsterdam]'),
            event,
            user: { id: 10 },
        }, 10);

        const entries = schedule?.days[0]?.entries.filter(e => e.type === 'shift') ?? [];
        expect(entries.map(e => ({
            id: e.assignmentId,
            hideNoRelief: e.shiftDetails.hideNoRelief,
        }))).toEqual([
            { id: 600, hideNoRelief: true },
            { id: 601, hideNoRelief: undefined },
            { id: 602, hideNoRelief: true },
        ]);
    });
});
