// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ProgramSlice } from '@lib/event/ProgramIndex';
import type { ScheduleProgram } from '@lib/event';
import type { ScheduleSlice, ShiftsSlice } from '@lib/event/ShiftIndex';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { getActiveProgramOverview } from './activeEvents';
import { getScheduleProgram } from '@lib/event/ScheduleProgram';

import { kActivityType } from '@lib/database/Types';

const kMinuteMs = 60 * 1000;
const kHourMs = 60 * kMinuteMs;

function buildScheduleProgram(params: {
    program: ProgramSlice;
    shifts?: ShiftsSlice;
    schedule?: ScheduleSlice;
}): ScheduleProgram {
    const program = new ProgramIndex(params.program);
    const shifts = new ShiftIndex(
        params.shifts ?? { shifts: [] },
        params.schedule ?? { assignments: [] },
        program);

    return getScheduleProgram(program, shifts);
}

describe('getActiveProgramOverview', () => {
    it('splits main events from long-running and single-activity locations', () => {
        const nowMs = 10 * kHourMs;
        const program = buildScheduleProgram({
            program: {
                areas: [
                    { id: 1, name: 'Main Hall', type: kActivityType.Program },
                    { id: 2, name: 'Bag Room', type: kActivityType.Program },
                ],
                locations: [
                    { id: 10, areaId: 1, name: 'Main Stage', type: kActivityType.Program },
                    { id: 11, areaId: 1, name: 'Theatre 1', type: kActivityType.Program },
                    { id: 20, areaId: 2, name: 'Bag Room', type: kActivityType.Program },
                ],
                activities: [
                    { id: 100, title: 'Cosplay Contest', type: kActivityType.Program, visible: true },
                    { id: 101, title: 'Next Act', type: kActivityType.Program, visible: true },
                    { id: 102, title: 'All-Day Expo', type: kActivityType.Program, visible: true },
                    { id: 103, title: 'Bag Room', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    // 1h main event on Main Stage (multi-activity location)
                    {
                        id: 1,
                        activityId: 100,
                        locationId: 10,
                        startMs: nowMs - 30 * kMinuteMs,
                        endMs: nowMs + 30 * kMinuteMs,
                    },
                    // Another event on Main Stage later so it is not a single-activity room
                    {
                        id: 2,
                        activityId: 101,
                        locationId: 10,
                        startMs: nowMs + 2 * kHourMs,
                        endMs: nowMs + 3 * kHourMs,
                    },
                    // 5h long-running event on Theatre 1 (>= 3h threshold)
                    {
                        id: 3,
                        activityId: 102,
                        locationId: 11,
                        startMs: nowMs - kHourMs,
                        endMs: nowMs + 4 * kHourMs,
                    },
                    // Short 2h block in a single-activity location (Bag Room)
                    {
                        id: 4,
                        activityId: 103,
                        locationId: 20,
                        startMs: nowMs - kHourMs,
                        endMs: nowMs + kHourMs,
                    },
                ],
            },
        });

        const overview = getActiveProgramOverview(program, nowMs);

        expect(overview.main.map(entry => ({
            title: entry.title,
            locationLabel: entry.locationLabel,
        }))).toEqual([
            { title: 'Cosplay Contest', locationLabel: 'Main Stage · Main Hall' },
        ]);

        expect(overview.ongoing.map(entry => ({
            title: entry.title,
            locationLabel: entry.locationLabel,
        }))).toEqual([
            { title: 'Bag Room', locationLabel: 'Bag Room' },
            { title: 'All-Day Expo', locationLabel: 'Theatre 1 · Main Hall' },
        ]);
    });

    it('applies custom ongoingThresholdMinutes on the exact boundary', () => {
        const nowMs = 10 * kHourMs;
        const program = buildScheduleProgram({
            program: {
                areas: [ { id: 1, name: 'Events', type: kActivityType.Program } ],
                locations: [ { id: 10, areaId: 1, name: 'Room A', type: kActivityType.Program } ],
                activities: [
                    { id: 100, title: 'Two-Hour Panel', type: kActivityType.Program, visible: true },
                    { id: 101, title: 'Later Panel', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    {
                        id: 1,
                        activityId: 100,
                        locationId: 10,
                        startMs: nowMs - kHourMs,
                        endMs: nowMs + kHourMs,
                    },
                    {
                        id: 2,
                        activityId: 101,
                        locationId: 10,
                        startMs: nowMs + 2 * kHourMs,
                        endMs: nowMs + 3 * kHourMs,
                    },
                ],
            },
        });

        expect(getActiveProgramOverview(program, nowMs, { ongoingThresholdMinutes: 120 }).ongoing)
            .toHaveLength(1);
        expect(getActiveProgramOverview(program, nowMs, { ongoingThresholdMinutes: 180 }).main)
            .toHaveLength(1);
    });

    it('controls hidden and synthetic activities independently', () => {
        const nowMs = 10 * kHourMs;
        const program = buildScheduleProgram({
            program: {
                areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
                locations: [
                    { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program },
                ],
                activities: [
                    { id: 100, title: 'Public Show', type: kActivityType.Program, visible: true },
                    { id: 101, title: 'Tech Rehearsal', type: kActivityType.Program, visible: false },
                ],
                timeslots: [
                    {
                        id: 1,
                        activityId: 100,
                        locationId: 10,
                        startMs: nowMs - 15 * kMinuteMs,
                        endMs: nowMs + 45 * kMinuteMs,
                    },
                    {
                        id: 2,
                        activityId: 101,
                        locationId: 10,
                        startMs: nowMs - 10 * kMinuteMs,
                        endMs: nowMs + 20 * kMinuteMs,
                    },
                ],
            },
            shifts: {
                shifts: [
                    {
                        id: 42,
                        teamId: 1,
                        categoryId: 1,
                        categoryName: 'Stewards',
                        countsContribution: true,
                        name: 'Steward Patrol',
                        excitement: 0.5,
                        locationId: 10,
                    },
                ],
            },
            schedule: {
                assignments: [
                    {
                        id: 1,
                        shiftId: 42,
                        userId: 1,
                        startMs: nowMs - 5 * kMinuteMs,
                        endMs: nowMs + 55 * kMinuteMs,
                    },
                ],
            },
        });

        expect(getActiveProgramOverview(program, nowMs).main.map(e => e.title)).toEqual([
            'Public Show',
        ]);

        expect(getActiveProgramOverview(program, nowMs, {
            includeHidden: true,
        }).main.map(e => e.title)).toEqual([
            'Tech Rehearsal',
            'Public Show',
        ]);

        expect(getActiveProgramOverview(program, nowMs, {
            includeSynthetic: true,
        }).main.map(e => e.title)).toEqual([
            'Public Show',
            'Steward Patrol',
        ]);

        expect(getActiveProgramOverview(program, nowMs, {
            includeHidden: true,
            includeSynthetic: true,
        }).main.map(e => e.title)).toEqual([
            'Tech Rehearsal',
            'Public Show',
            'Steward Patrol',
        ]);
    });

    it('includes non-ongoing events starting within the next 30 minutes', () => {
        const nowMs = 10 * kHourMs;
        const program = buildScheduleProgram({
            program: {
                areas: [
                    { id: 1, name: 'Main Hall', type: kActivityType.Program },
                    { id: 2, name: 'Dealer Room', type: kActivityType.Program },
                ],
                locations: [
                    { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program },
                    { id: 20, areaId: 2, name: 'Dealer Room', type: kActivityType.Program },
                ],
                activities: [
                    { id: 100, title: 'Active Now', type: kActivityType.Program, visible: true },
                    { id: 101, title: 'Starts in 30m', type: kActivityType.Program, visible: true },
                    { id: 102, title: 'Starts in 10m', type: kActivityType.Program, visible: true },
                    { id: 103, title: 'Starts in 31m', type: kActivityType.Program, visible: true },
                    { id: 104, title: 'Dealer Room', type: kActivityType.Program, visible: true },
                ],
                timeslots: [
                    {
                        id: 1,
                        activityId: 100,
                        locationId: 10,
                        startMs: nowMs - 15 * kMinuteMs,
                        endMs: nowMs + 15 * kMinuteMs,
                    },
                    {
                        id: 2,
                        activityId: 101,
                        locationId: 10,
                        startMs: nowMs + 30 * kMinuteMs,
                        endMs: nowMs + 90 * kMinuteMs,
                    },
                    {
                        id: 3,
                        activityId: 102,
                        locationId: 10,
                        startMs: nowMs + 10 * kMinuteMs,
                        endMs: nowMs + 70 * kMinuteMs,
                    },
                    {
                        id: 4,
                        activityId: 103,
                        locationId: 10,
                        startMs: nowMs + 31 * kMinuteMs,
                        endMs: nowMs + 91 * kMinuteMs,
                    },
                    {
                        id: 5,
                        activityId: 104,
                        locationId: 20,
                        startMs: nowMs + 5 * kMinuteMs,
                        endMs: nowMs + 6 * kHourMs,
                    },
                ],
            },
        });

        const overview = getActiveProgramOverview(program, nowMs);

        expect(overview.upcomingSoon.map(entry => entry.title)).toEqual([
            'Starts in 10m',
            'Starts in 30m',
        ]);
    });
});
