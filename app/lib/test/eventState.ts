// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { EventRole, EventTeam } from '@lib/event/Types';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex, type ProgramSlice } from '@lib/event/ProgramIndex';
import { ShiftIndex, type ScheduleSlice, type ShiftsSlice } from '@lib/event/ShiftIndex';
import { type RawVolunteerRecord, VolunteerIndex } from '@lib/event/VolunteerIndex';

export const kTestTimeZone = 'Europe/Amsterdam';

/**
 * Parses an ISO string (without bracketed time zone) into a `Temporal.ZonedDateTime` in
 * `kTestTimeZone` (`Europe/Amsterdam`).
 */
export function zdt(iso: string, timeZone: string = kTestTimeZone): Temporal.ZonedDateTime {
    return Temporal.ZonedDateTime.from(`${iso}[${timeZone}]`);
}

/**
 * Parses an ISO string into epoch milliseconds in `kTestTimeZone`.
 */
export function ms(iso: string, timeZone: string = kTestTimeZone): number {
    return zdt(iso, timeZone).epochMilliseconds;
}

/**
 * Builds a `CachedEvent` fixture with sensible defaults for AnimeCon 2026.
 */
export function buildTestEvent(overrides: Partial<CachedEvent> = {}): CachedEvent {
    return {
        id: 7,
        slug: '2026',
        name: 'AnimeCon 2026',
        shortName: 'AnimeCon 2026',
        published: true,
        startTime: zdt('2026-06-12T12:00:00+02:00'),
        endTime: zdt('2026-06-14T18:00:00+02:00'),
        timeZone: kTestTimeZone,
        flags: {
            enableBuildUp: false,
            enableHotel: false,
            enableKnowledgeBase: false,
            enableRefunds: false,
            enableTearDown: false,
            enableTraining: false,
        },
        integrations: {},
        ...overrides,
    };
}

/**
 * Builds an `EventTeam` fixture from minimal required fields.
 */
function buildTestTeam(
    overrides: Partial<EventTeam> & Pick<EventTeam, 'id' | 'slug'>): EventTeam
{
    const name = overrides.name ?? overrides.slug;
    return {
        name,
        title: overrides.title ?? name,
        colourLight: '#1976d2',
        colourDark: '#90caf9',
        enableDutyBook: false,
        enableScheduling: true,
        ...overrides,
    };
}

/**
 * Builds a `RawVolunteerRecord` fixture with empty availability defaults.
 */
function buildTestVolunteer(
    overrides: Partial<RawVolunteerRecord> & Pick<RawVolunteerRecord, 'id'>): RawVolunteerRecord
{
    const name = overrides.name ?? `Volunteer ${overrides.id}`;
    return {
        name,
        firstName: overrides.firstName ?? name.split(' ')[0],
        participations: [],
        availability: {
            exceptions: [],
            requestedTimeslotIds: [],
        },
        ...overrides,
    };
}

type RawShiftRecord = ShiftsSlice['shifts'][number];

/**
 * Builds a shift definition with default category and contribution flags.
 */
function buildTestShift(
    overrides: Partial<RawShiftRecord> & Pick<RawShiftRecord, 'id' | 'teamId' | 'name'>)
        : RawShiftRecord
{
    return {
        categoryId: 1,
        categoryName: 'General',
        countsContribution: true,
        excitement: 0.5,
        ...overrides,
    };
}

export interface BuildTestEventStateOptions {
    event?: Partial<CachedEvent>;
    areas?: ProgramSlice['areas'];
    locations?: ProgramSlice['locations'];
    activities?: ProgramSlice['activities'];
    timeslots?: ProgramSlice['timeslots'];
    shifts?: readonly (Partial<RawShiftRecord> & Pick<RawShiftRecord, 'id' | 'teamId' | 'name'>)[];
    assignments?: ScheduleSlice['assignments'];
    teams?: readonly (Partial<EventTeam> & Pick<EventTeam, 'id' | 'slug'>)[];
    roles?: readonly EventRole[];
    teamVisibility?: ReadonlyMap<number, ReadonlySet<number>>;
    volunteers?: readonly (Partial<RawVolunteerRecord> & Pick<RawVolunteerRecord, 'id'>)[];
    boundaryHours?: { beforeStart: number; afterEnd: number };
}

/**
 * Builds a complete `EventState` from declarative slices with sensible defaults.
 */
export function buildTestEventState(options: BuildTestEventStateOptions = {}): EventState {
    const event = buildTestEvent(options.event);
    const program = new ProgramIndex({
        areas: options.areas ?? [],
        locations: options.locations ?? [],
        activities: options.activities ?? [],
        timeslots: options.timeslots ?? [],
    });

    const shifts = new ShiftIndex(
        { shifts: (options.shifts ?? []).map(buildTestShift) },
        { assignments: options.assignments ?? [] },
        program);

    const volunteers = new VolunteerIndex(
        {
            teams: (options.teams ?? []).map(buildTestTeam),
            roles: options.roles ?? [
                { id: 1, name: 'Volunteer', order: 1, isLeader: false },
                { id: 2, name: 'Senior', order: 2, isLeader: true },
            ],
            teamVisibility: options.teamVisibility,
        },
        { volunteers: (options.volunteers ?? []).map(buildTestVolunteer) },
        {
            startTime: event.startTime,
            endTime: event.endTime,
            timeZone: event.timeZone,
            boundaryHours: options.boundaryHours ?? { beforeStart: 2, afterEnd: 0 },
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
