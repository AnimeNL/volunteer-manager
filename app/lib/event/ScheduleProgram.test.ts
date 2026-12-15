// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { EventState } from './EventState';
import { ProgramIndex, type ProgramSlice } from './ProgramIndex';
import { ShiftIndex, type ScheduleSlice, type ShiftsSlice } from './ShiftIndex';
import { VolunteerIndex } from './VolunteerIndex';
import { kInternalActivityOffset } from './ScheduleProgram';

import { kActivityType } from '@lib/database';

function buildEventState(params: {
    program: ProgramSlice;
    shifts: ShiftsSlice;
    schedule: ScheduleSlice;
}): EventState {
    const startTime = Temporal.ZonedDateTime.from('2026-06-05T08:00:00Z[UTC]');
    const endTime = Temporal.ZonedDateTime.from('2026-06-07T20:00:00Z[UTC]');

    const program = new ProgramIndex(params.program);
    const shifts = new ShiftIndex(params.shifts, params.schedule, program);
    const volunteers = new VolunteerIndex(
        { teams: [], roles: [] },
        { volunteers: [] },
        {
            startTime,
            endTime,
            timeZone: 'Europe/Amsterdam',
            boundaryHours: { beforeStart: 2, afterEnd: 2 },
        },
        program,
        shifts);

    return new EventState({
        eventId: 1,
        eventSlug: '2026',
        festivalId: 100,
        timeZone: 'Europe/Amsterdam',
        program,
        shifts,
        volunteers,
    });
}

describe('EventState.scheduleProgram', () => {
    it('synthesises activities and merged timeslots for shifts without activityIds', () => {
        const state = buildEventState({
            program: {
                areas: [
                    { id: 1, name: 'Main Building', type: kActivityType.Program },
                    { id: 2, name: 'Backstage', type: kActivityType.Internal },
                    { id: 3, name: 'Unused Internal', type: kActivityType.Internal },
                ],
                locations: [
                    { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                    { id: 20, areaId: 2, name: 'Volunteer Lounge', type: kActivityType.Internal },
                    { id: 30, areaId: 3, name: 'Storage', type: kActivityType.Internal },
                ],
                activities: [
                    {
                        id: 500,
                        title: 'Opening Ceremony',
                        type: kActivityType.Program,
                        visible: true,
                    },
                ],
                timeslots: [
                    { id: 1000, activityId: 500, locationId: 10, startMs: 1000, endMs: 2000 },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 42,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Info Desk',
                        excitement: 0.5,
                        locationId: 20,
                    },
                    {
                        id: 43,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Unscheduled Shift',
                        excitement: 0.5,
                        locationId: 30,
                    },
                ],
            },
            schedule: {
                assignments: [
                    // Overlapping and contiguous assignments merge into [1000, 4000).
                    { id: 1, shiftId: 42, userId: 1, startMs: 1000, endMs: 2500 },
                    { id: 2, shiftId: 42, userId: 2, startMs: 2000, endMs: 3000 },
                    { id: 3, shiftId: 42, userId: 3, startMs: 3000, endMs: 4000 },
                    // Separate window after a gap: [6000, 7000).
                    { id: 4, shiftId: 42, userId: 4, startMs: 6000, endMs: 7000 },
                ],
            },
        });

        const scheduleProgram = state.scheduleProgram;
        const syntheticId = kInternalActivityOffset + 42;

        expect(scheduleProgram.isSyntheticActivity(syntheticId)).toBe(true);
        expect(scheduleProgram.isSyntheticActivity(500)).toBe(false);

        // Backstage is included because Info Desk is scheduled there; Unused Internal is omitted.
        expect(scheduleProgram.getAreas().map(area => area.name)).toEqual([
            'Backstage', 'Main Building',
        ]);
        expect(scheduleProgram.getLocations(2).map(location => location.name)).toEqual([
            'Volunteer Lounge',
        ]);

        const activity = scheduleProgram.getActivity(syntheticId);
        expect(activity).toBeDefined();
        expect(activity?.title).toBe('Info Desk');
        expect(activity?.visible).toBe(false);

        const timeslots = scheduleProgram.getTimeslotsForActivity(syntheticId);
        expect(timeslots.map(slot => ({
            locationId: slot.locationId,
            startMs: slot.startMs,
            endMs: slot.endMs,
        }))).toEqual([
            { locationId: 20, startMs: 1000, endMs: 4000 },
            { locationId: 20, startMs: 6000, endMs: 7000 },
        ]);

        expect(scheduleProgram.getTimeslotsForLocation(20)).toHaveLength(2);
        expect(scheduleProgram.getActiveTimeslotsAt(2500, { areaId: 2 })).toHaveLength(1);
        expect(scheduleProgram.getActiveTimeslotsAt(5000, { areaId: 2 })).toHaveLength(0);

        expect(scheduleProgram.getActivityIdForShift(42)).toBe(syntheticId);
        expect(scheduleProgram.getActivityIdForShift(43)).toBeUndefined();
        expect(scheduleProgram.getAssignmentsForActivity(syntheticId)).toHaveLength(4);
    });

    it('preserves real program activities and synthesises timeslots for internal activities', () => {
        const state = buildEventState({
            program: {
                areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
                locations: [
                    { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                    { id: 11, areaId: 1, name: 'Staff Room', type: kActivityType.Internal },
                ],
                activities: [
                    {
                        id: 500,
                        title: 'Opening Ceremony',
                        type: kActivityType.Program,
                        visible: true,
                    },
                    {
                        id: 501,
                        title: 'Crew Briefing',
                        type: kActivityType.Internal,
                        visible: false,
                        locationId: 11,
                    },
                ],
                timeslots: [
                    { id: 1000, activityId: 500, locationId: 10, startMs: 1000, endMs: 2000 },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 1,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Opening Crowd Control',
                        excitement: 0.5,
                        activityId: 500,
                    },
                    {
                        id: 2,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Stewards Briefing',
                        excitement: 0.5,
                        activityId: 501,
                    },
                ],
            },
            schedule: {
                assignments: [
                    { id: 1, shiftId: 1, userId: 1, startMs: 500, endMs: 2500 },
                    { id: 2, shiftId: 2, userId: 1, startMs: 3000, endMs: 4000 },
                ],
            },
        });

        const scheduleProgram = state.scheduleProgram;

        // Real program activity keeps its original timeslot and visibility.
        expect(scheduleProgram.getActivity(500)?.visible).toBe(true);
        expect(scheduleProgram.getTimeslotsForActivity(500).map(slot => slot.id)).toEqual([ 1000 ]);
        expect(scheduleProgram.getActivityIdForShift(1)).toBe(500);
        expect(scheduleProgram.getAssignmentsForActivity(500).map(a => a.id)).toEqual([ 1 ]);

        // Internal activity is surfaced under its existing ID with merged shift timeslots.
        expect(scheduleProgram.getActivity(501)?.title).toBe('Crew Briefing');
        expect(scheduleProgram.getActivity(501)?.visible).toBe(false);
        expect(scheduleProgram.getTimeslotsForActivity(501).map(slot => ({
            locationId: slot.locationId,
            startMs: slot.startMs,
            endMs: slot.endMs,
        }))).toEqual([ { locationId: 11, startMs: 3000, endMs: 4000 } ]);
        expect(scheduleProgram.getActivityIdForShift(2)).toBe(501);
        expect(scheduleProgram.getAssignmentsForActivity(501).map(a => a.id)).toEqual([ 2 ]);
    });

    it('falls back to the first program location and caches per ShiftIndex', () => {
        const state = buildEventState({
            program: {
                areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
                locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
                activities: [
                    { id: 500, title: 'Opening', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    { id: 1000, activityId: 500, locationId: 10, startMs: 1000, endMs: 2000 },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 77,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Roaming Backup',
                        excitement: 0.5,
                    },
                ],
            },
            schedule: {
                assignments: [
                    { id: 1, shiftId: 77, userId: 1, startMs: 2000, endMs: 3000 },
                ],
            },
        });

        const first = state.scheduleProgram;
        const second = state.scheduleProgram;

        expect(first).toBe(second);
        expect(first.getTimeslotsForActivity(kInternalActivityOffset + 77)).toHaveLength(1);
        expect(first.getTimeslotsForActivity(kInternalActivityOffset + 77)[0].locationId).toBe(10);
    });

    it('omits unlinked shifts cleanly when no locations exist at all', () => {
        const state = buildEventState({
            program: { areas: [], locations: [], activities: [], timeslots: [] },
            shifts: {
                shifts: [
                    {
                        id: 1,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Orphan Shift',
                        excitement: 0.5,
                    },
                ],
            },
            schedule: {
                assignments: [ { id: 1, shiftId: 1, userId: 1, startMs: 1000, endMs: 2000 } ],
            },
        });

        const scheduleProgram = state.scheduleProgram;
        expect(scheduleProgram.getAreas()).toEqual([]);
        expect(scheduleProgram.getActivityIdForShift(1)).toBeUndefined();
    });

    it('returns overlapping timeslots across real and synthetic activities', () => {
        const state = buildEventState({
            program: {
                areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
                locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
                activities: [
                    { id: 500, title: 'Opening', type: kActivityType.Program, visible: true },
                    { id: 501, title: 'Closing', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    { id: 1000, activityId: 500, locationId: 10, startMs: 1000, endMs: 2000 },
                    { id: 1001, activityId: 501, locationId: 10, startMs: 5000, endMs: 6000 },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 42,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Setup Shift',
                        excitement: 0.5,
                        locationId: 10,
                    },
                ],
            },
            schedule: {
                assignments: [
                    { id: 1, shiftId: 42, userId: 1, startMs: 1500, endMs: 3000 },
                ],
            },
        });

        const scheduleProgram = state.scheduleProgram;
        expect(scheduleProgram.getOverlappingTimeslots(1800, 3500).map(slot => slot.activityId))
            .toEqual([ 500, kInternalActivityOffset + 42 ]);
        expect(scheduleProgram.getOverlappingTimeslots(1800, 3500, { includeHidden: false })
            .map(slot => slot.activityId)).toEqual([ 500 ]);
    });

    it('resolves shift definitions for program and synthetic activities', () => {
        const state = buildEventState({
            program: {
                areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
                locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
                activities: [
                    { id: 500, title: 'Opening', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    { id: 1000, activityId: 500, locationId: 10, startMs: 1000, endMs: 2000 },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 41,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Crew Opening',
                        excitement: 0.5,
                        activityId: 500,
                    },
                    {
                        id: 42,
                        teamId: 2,
                        categoryId: 1,
                        categoryName: 'General',
                        countsContribution: true,
                        name: 'Setup Shift',
                        excitement: 0.5,
                        locationId: 10,
                    },
                ],
            },
            schedule: {
                assignments: [
                    { id: 1, shiftId: 42, userId: 1, startMs: 1500, endMs: 3000 },
                ],
            },
        });

        const scheduleProgram = state.scheduleProgram;
        expect(scheduleProgram.getShiftsForActivity(500).map(shift => shift.id)).toEqual([ 41 ]);
        expect(scheduleProgram.getShiftsForActivity(kInternalActivityOffset + 42)
            .map(shift => shift.id)).toEqual([ 42 ]);
        expect(scheduleProgram.getShiftsForActivity(999)).toEqual([]);
    });
});
