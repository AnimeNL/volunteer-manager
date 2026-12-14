// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShiftAssignment } from '@lib/event';
import type { ScheduleAccessContext } from '../../lib/access';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { VolunteerIndex } from '@lib/event/VolunteerIndex';
import { findClashingAssignment, getOpenShiftsCount, getOpenShiftsData } from './openShiftsData';

vi.mock('@lib/Settings', () => ({
    readSetting: vi.fn().mockResolvedValue(true),
}));

const kAssignments: EventShiftAssignment[] = [
    {
        id: 1,
        shiftId: 10,
        userId: 42,
        teamId: 1,
        startMs: 14_000,
        endMs: 16_000,
    },
    {
        id: 2,
        shiftId: 11,
        userId: 42,
        teamId: 1,
        startMs: 18_000,
        endMs: 20_000,
    },
];

describe('findClashingAssignment', () => {
    it('detects overlapping intervals and ignores adjacent back-to-back shifts', () => {
        // Adjacent before: [12_000, 14_000) touches 14_000 without overlapping.
        expect(findClashingAssignment({ startMs: 12_000, endMs: 14_000 }, kAssignments))
            .toBeUndefined();

        // Adjacent after: [16_000, 18_000) fits cleanly between both shifts.
        expect(findClashingAssignment({ startMs: 16_000, endMs: 18_000 }, kAssignments))
            .toBeUndefined();

        // Partial overlap at the end of shift 1.
        expect(findClashingAssignment({ startMs: 15_000, endMs: 17_000 }, kAssignments)?.id)
            .toBe(1);

        // Fully contained within shift 2.
        expect(findClashingAssignment({ startMs: 18_500, endMs: 19_500 }, kAssignments)?.id)
            .toBe(2);

        // Non-overlapping after all shifts.
        expect(findClashingAssignment({ startMs: 20_500, endMs: 22_000 }, kAssignments))
            .toBeUndefined();
    });
});

function buildOpenShiftsContext(userId: number): ScheduleAccessContext {
    const startTime = Temporal.ZonedDateTime.from('2026-04-17T12:00:00Z[Europe/Amsterdam]');
    const endTime = Temporal.ZonedDateTime.from('2026-04-19T18:00:00Z[Europe/Amsterdam]');
    const currentTime = Temporal.ZonedDateTime.from('2026-04-18T12:00:00Z[Europe/Amsterdam]');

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
                    id: 100,
                    teamId: 2,
                    categoryId: 1,
                    categoryName: 'Steward',
                    countsContribution: true,
                    name: 'Heat Blasters',
                    excitement: 1,
                },
                {
                    id: 101,
                    teamId: 2,
                    categoryId: 1,
                    categoryName: 'Steward',
                    countsContribution: true,
                    name: 'Entrance Patrol',
                    excitement: 1,
                },
            ],
        },
        {
            assignments: [
                // Offered up by the signed-in volunteer (should be visible, non-clashing, own).
                {
                    id: 501,
                    shiftId: 100,
                    userId,
                    available: true,
                    startMs: Temporal.ZonedDateTime.from(
                        '2026-04-18T18:00:00[Europe/Amsterdam]').epochMilliseconds,
                    endMs: Temporal.ZonedDateTime.from(
                        '2026-04-18T21:30:00[Europe/Amsterdam]').epochMilliseconds,
                },
                // Offered up by another volunteer, overlapping with the volunteer's own shift 501.
                {
                    id: 502,
                    shiftId: 101,
                    userId: 99,
                    available: true,
                    startMs: Temporal.ZonedDateTime.from(
                        '2026-04-18T19:00:00[Europe/Amsterdam]').epochMilliseconds,
                    endMs: Temporal.ZonedDateTime.from(
                        '2026-04-18T21:00:00[Europe/Amsterdam]').epochMilliseconds,
                },
            ],
        },
        program);

    const volunteers = new VolunteerIndex(
        {
            teams: [
                {
                    id: 2,
                    slug: 'stewards',
                    name: 'Stewards',
                    title: 'Stewards',
                    colourLight: '#000000',
                    colourDark: '#ffffff',
                    enableDutyBook: true,
                    enableScheduling: true,
                },
            ],
            roles: [
                { id: 1, name: 'Steward', order: 1, isLeader: false },
            ],
            teamVisibility: new Map(),
        },
        {
            volunteers: [
                {
                    id: userId,
                    name: 'Peter Beverloo',
                    firstName: 'Peter',
                    availability: {
                        exceptions: [],
                        requestedTimeslotIds: [],
                    },
                    participations: [
                        { teamId: 2, roleId: 1 },
                    ],
                },
                {
                    id: 99,
                    name: 'Other Volunteer',
                    firstName: 'Other',
                    availability: {
                        exceptions: [],
                        requestedTimeslotIds: [],
                    },
                    participations: [
                        { teamId: 2, roleId: 1 },
                    ],
                },
            ],
        },
        {
            startTime,
            endTime,
            timeZone: 'Europe/Amsterdam',
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        },
        program,
        shifts);

    const eventState = new EventState({
        eventId: 15,
        eventSlug: '2026',
        timeZone: 'Europe/Amsterdam',
        program,
        shifts,
        volunteers,
    });

    return {
        currentTime,
        eventState,
        user: { id: userId },
    } as unknown as ScheduleAccessContext;
}

describe('getOpenShiftsCount and getOpenShiftsData', () => {
    it('includes the volunteer’s own offered shifts without self-clashing', async () => {
        const context = buildOpenShiftsContext(/* userId= */ 1);

        expect(await getOpenShiftsCount(context)).toBe(2);

        const days = await getOpenShiftsData(context);
        expect(days).toHaveLength(1);
        expect(days[0].entries).toHaveLength(2);

        const [ ownOffer, otherOffer ] = days[0].entries;
        expect(ownOffer.id).toBe(501);
        expect(ownOffer.title).toBe('Heat Blasters');
        expect(ownOffer.isOwnOffer).toBe(true);
        expect(ownOffer.clash).toBeUndefined();

        expect(otherOffer.id).toBe(502);
        expect(otherOffer.title).toBe('Entrance Patrol');
        expect(otherOffer.isOwnOffer).toBe(false);
        expect(otherOffer.clash?.title).toBe('Heat Blasters');
    });
});
