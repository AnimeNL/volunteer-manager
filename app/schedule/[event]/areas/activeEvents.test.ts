// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type BuildTestEventStateOptions, buildTestEventState } from '@lib/test/eventState';
import { countActiveEventsByArea, getActiveProgramOverview } from './activeEvents';

import { kActivityType } from '@lib/database';

const kMinuteMs = 60 * 1000;
const kNowMs = 10 * 60 * kMinuteMs;

function activity(id: number, title: string, visible = true) {
    return { id, title, type: kActivityType.Program, visible };
}

function area(id: number, name: string) {
    return { id, name, type: kActivityType.Program };
}

function location(id: number, areaId: number, name: string) {
    return { id, areaId, name, type: kActivityType.Program };
}

function timeslot(
    id: number, activityId: number, locationId: number, startM: number, endM: number)
{
    return { id, activityId, locationId, startMs: kNowMs + startM * kMinuteMs,
        endMs: kNowMs + endM * kMinuteMs };
}

function programFor(options: BuildTestEventStateOptions) {
    return buildTestEventState(options).scheduleProgram;
}

describe('getActiveProgramOverview', () => {
    it('splits main events from long-running and single-activity locations', () => {
        const program = programFor({
            areas: [ area(1, 'Main Hall'), area(2, 'Bag Room') ],
            locations: [
                location(10, 1, 'Main Stage'),
                location(11, 1, 'Theatre 1'),
                location(20, 2, 'Bag Room'),
            ],
            activities: [
                activity(100, 'Cosplay Contest'),
                activity(101, 'Next Act'),
                activity(102, 'All-Day Expo'),
                activity(103, 'Bag Room'),
            ],
            timeslots: [
                timeslot(1, 100, 10, -30, 30),    // 1h main event on multi-activity location
                timeslot(2, 101, 10, 120, 180),   // later event on Main Stage
                timeslot(3, 102, 11, -60, 240),   // 5h long-running (>= 3h threshold)
                timeslot(4, 103, 20, -60, 60),    // 2h in single-activity location
                timeslot(5, 101, 11, 300, 360),   // later event on Theatre 1 (multi-activity)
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
        expect([ ...countActiveEventsByArea(overview).entries() ]).toEqual([
            [ 1, 2 ],
            [ 2, 1 ],
        ]);
        expect(getActiveProgramOverview(program, kNowMs, { ongoingThresholdMinutes: 300 }).ongoing)
            .toHaveLength(2);
        expect(getActiveProgramOverview(program, kNowMs, { ongoingThresholdMinutes: 301 }).main)
            .toHaveLength(2);
    });

    it('controls hidden and synthetic activities independently', () => {
        const program = programFor({
            areas: [ area(1, 'Main Hall') ],
            locations: [ location(10, 1, 'Stage') ],
            activities: [
                activity(100, 'Public Show'),
                activity(101, 'Tech Rehearsal', /* visible= */ false),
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
            areas: [ area(1, 'Main Hall'), area(2, 'Dealer Room') ],
            locations: [ location(10, 1, 'Stage'), location(20, 2, 'Dealer Room') ],
            activities: [
                activity(100, 'Active Now'),
                activity(101, 'Starts in 30m'),
                activity(102, 'Starts in 10m'),
                activity(103, 'Starts in 31m'),
                activity(104, 'Dealer Room'),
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
});
