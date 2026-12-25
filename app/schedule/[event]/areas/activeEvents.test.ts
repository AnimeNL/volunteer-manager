// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type BuildTestEventStateOptions, buildTestEventState } from '@lib/test/eventState';
import { countActiveEventsByArea, getActiveProgramOverview } from './activeEvents';

import { kActivityType } from '@lib/database';

const kMinuteMs = 60 * 1000;
const kHourMs = 60 * kMinuteMs;
const kNowMs = 10 * kHourMs;

function timeslot(id: number, activityId: number, locationId: number, startM: number, endM: number) {
    return {
        id,
        activityId,
        locationId,
        startMs: kNowMs + startM * kMinuteMs,
        endMs: kNowMs + endM * kMinuteMs,
    };
}

function programFor(options: BuildTestEventStateOptions) {
    return buildTestEventState(options).scheduleProgram;
}

describe('getActiveProgramOverview', () => {
    it('splits main events from long-running and single-activity locations', () => {
        const program = programFor({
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
                timeslot(1, 100, 10, -30, 30),    // 1h main event on multi-activity location
                timeslot(2, 101, 10, 120, 180),   // later event on Main Stage
                timeslot(3, 102, 11, -60, 240),   // 5h long-running (>= 3h threshold)
                timeslot(4, 103, 20, -60, 60),    // 2h in single-activity location
            ],
        });

        const overview = getActiveProgramOverview(program, kNowMs);
        expect(overview.main.map(e => ({ title: e.title, locationLabel: e.locationLabel })))
            .toEqual([ { title: 'Cosplay Contest', locationLabel: 'Main Stage · Main Hall' } ]);
        expect(overview.ongoing.map(e => ({ title: e.title, locationLabel: e.locationLabel })))
            .toEqual([
                { title: 'Bag Room', locationLabel: 'Bag Room' },
                { title: 'All-Day Expo', locationLabel: 'Theatre 1 · Main Hall' },
            ]);
    });

    it('applies custom ongoingThresholdMinutes on the exact boundary', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Events', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Room A', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Two-Hour Panel', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Later Panel', type: kActivityType.Program, visible: true },
            ],
            timeslots: [ timeslot(1, 100, 10, -60, 60), timeslot(2, 101, 10, 120, 180) ],
        });

        expect(getActiveProgramOverview(program, kNowMs, { ongoingThresholdMinutes: 120 }).ongoing)
            .toHaveLength(1);
        expect(getActiveProgramOverview(program, kNowMs, { ongoingThresholdMinutes: 180 }).main)
            .toHaveLength(1);
    });

    it('controls hidden and synthetic activities independently', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Public Show', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Tech Rehearsal', type: kActivityType.Program, visible: false },
            ],
            timeslots: [ timeslot(1, 100, 10, -15, 45), timeslot(2, 101, 10, -10, 20) ],
            shifts: [ { id: 42, teamId: 1, name: 'Steward Patrol', locationId: 10 } ],
            assignments: [
                { id: 1, shiftId: 42, userId: 1,
                    startMs: kNowMs - 5 * kMinuteMs, endMs: kNowMs + 55 * kMinuteMs },
            ],
        });

        const titles = (opts?: { includeHidden?: boolean; includeSynthetic?: boolean }) =>
            getActiveProgramOverview(program, kNowMs, opts).main.map(e => e.title);

        expect(titles()).toEqual([ 'Public Show' ]);
        expect(titles({ includeHidden: true })).toEqual([ 'Tech Rehearsal', 'Public Show' ]);
        expect(titles({ includeSynthetic: true })).toEqual([ 'Public Show', 'Steward Patrol' ]);
        expect(titles({ includeHidden: true, includeSynthetic: true }))
            .toEqual([ 'Tech Rehearsal', 'Public Show', 'Steward Patrol' ]);
    });

    it('includes non-ongoing events starting within the next 30 minutes', () => {
        const program = programFor({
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
                timeslot(1, 100, 10, -15, 15),
                timeslot(2, 101, 10, 30, 90),
                timeslot(3, 102, 10, 10, 70),
                timeslot(4, 103, 10, 31, 91),
                timeslot(5, 104, 20, 5, 360),  // ongoing single-activity room excluded
            ],
        });

        expect(getActiveProgramOverview(program, kNowMs).upcomingSoon.map(e => e.title))
            .toEqual([ 'Starts in 10m', 'Starts in 30m' ]);
    });

    it('counts only main and ongoing visible events per area', () => {
        const program = programFor({
            areas: [
                { id: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 2, name: 'Dealer Room', type: kActivityType.Program },
            ],
            locations: [
                { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program },
                { id: 20, areaId: 2, name: 'Dealer Room', type: kActivityType.Program },
            ],
            activities: [
                { id: 100, title: 'Active Show', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Hidden Rehearsal', type: kActivityType.Program, visible: false },
                { id: 102, title: 'Starting Soon', type: kActivityType.Program, visible: true },
                { id: 103, title: 'Dealer Room', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                timeslot(1, 100, 10, -15, 45),
                timeslot(2, 101, 10, -10, 20),
                timeslot(3, 102, 10, 10, 70),
                timeslot(4, 103, 20, -60, 60),
            ],
            shifts: [ { id: 42, teamId: 1, name: 'Steward Patrol', locationId: 10 } ],
            assignments: [
                {
                    id: 1, shiftId: 42, userId: 1,
                    startMs: kNowMs - 5 * kMinuteMs, endMs: kNowMs + 55 * kMinuteMs,
                },
            ],
        });

        const overview = getActiveProgramOverview(program, kNowMs);
        expect([ ...countActiveEventsByArea(overview).entries() ]).toEqual([
            [ 1, 1 ],
            [ 2, 1 ],
        ]);
    });
});
