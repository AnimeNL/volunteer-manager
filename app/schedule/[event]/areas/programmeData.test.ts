// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type BuildTestEventStateOptions, buildTestEventState, ms } from '@lib/test/eventState';
import { ProgrammeSchedule } from './programmeData';

import { kActivityType } from '@lib/database';

const kTimeZone = 'Europe/Amsterdam';

function programFor(options: BuildTestEventStateOptions) {
    return buildTestEventState(options).scheduleProgram;
}

describe('ProgrammeSchedule', () => {
    it('buckets sessions into chronological blocks, hides empty blocks, and excludes synthetic shifts', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Opening Talk', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Afternoon Panel', type: kActivityType.Program, visible: true },
                { id: 102, title: 'Cosplay Final', type: kActivityType.Program, visible: true },
                { id: 103, title: 'Midnight Concert', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-05T10:30:00+02:00'),
                    endMs: ms('2026-06-05T11:30:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-05T13:00:00+02:00'),
                    endMs: ms('2026-06-05T14:00:00+02:00'),
                },
                {
                    id: 3,
                    activityId: 102,
                    locationId: 10,
                    startMs: ms('2026-06-05T17:00:00+02:00'),
                    endMs: ms('2026-06-05T18:30:00+02:00'),
                },
                {
                    id: 4,
                    activityId: 103,
                    locationId: 10,
                    startMs: ms('2026-06-05T21:00:00+02:00'),
                    endMs: ms('2026-06-05T22:30:00+02:00'),
                },
                // Saturday has only Morning and Evening (Afternoon & Late night should be omitted).
                {
                    id: 5,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-06T12:59:00+02:00'),
                    endMs: ms('2026-06-06T13:30:00+02:00'),
                },
                {
                    id: 6,
                    activityId: 102,
                    locationId: 10,
                    startMs: ms('2026-06-06T20:59:00+02:00'),
                    endMs: ms('2026-06-06T21:30:00+02:00'),
                },
            ],
            shifts: [ { id: 42, teamId: 1, name: 'Steward Patrol', locationId: 10 } ],
            assignments: [
                {
                    id: 1,
                    shiftId: 42,
                    userId: 1,
                    startMs: ms('2026-06-05T14:00:00+02:00'),
                    endMs: ms('2026-06-05T16:00:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T17:30:00+02:00')).build();

        expect(view.days).toHaveLength(2);
        expect(view.days[0].blocks.map(b => ({ id: b.id, count: b.count }))).toEqual([
            { id: 'morning', count: 1 },
            { id: 'afternoon', count: 1 },
            { id: 'evening', count: 1 },
            { id: 'late-night', count: 1 },
        ]);
        expect(view.days[1].blocks.map(b => ({ id: b.id, count: b.count }))).toEqual([
            { id: 'morning', count: 1 },
            { id: 'evening', count: 1 },
        ]);
        expect(view.defaultDayKey).toBe('2026-06-05');
        expect(view.defaultBlockId).toBe('now');
        expect(view.days[0].now?.blockId).toBe('evening');
        expect(view.days[0].now?.sessions.map(s => s.title)).toEqual([ 'Cosplay Final' ]);
    });

    it('respects the 04:00 logical day rollover boundary for post-midnight sessions', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Late Anime', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Early Yoga', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                // 03:59 on Saturday belongs to Friday Late night.
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-06T03:59:00+02:00'),
                    endMs: ms('2026-06-06T04:30:00+02:00'),
                },
                // 04:00 on Saturday starts Saturday Morning.
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-06T04:00:00+02:00'),
                    endMs: ms('2026-06-06T05:00:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-01T10:00:00+02:00')).build();

        expect(view.days.map(d => d.dateKey)).toEqual([ '2026-06-05', '2026-06-06' ]);
        expect(view.days[0].blocks.map(b => b.id)).toEqual([ 'late-night' ]);
        expect(view.days[0].blocks[0].sessions.map(s => s.title)).toEqual([ 'Late Anime' ]);
        expect(view.days[1].blocks.map(b => b.id)).toEqual([ 'morning' ]);
        expect(view.days[1].blocks[0].sessions.map(s => s.title)).toEqual([ 'Early Yoga' ]);

        // Pre-event defaults to first day and its first non-empty block.
        expect(view.defaultDayKey).toBe('2026-06-05');
        expect(view.defaultBlockId).toBe('late-night');
    });

    it('separates ongoing and single-activity spaces from timed blocks', () => {
        const program = programFor({
            areas: [
                { id: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 2, name: 'Dealer Room', type: kActivityType.Program },
            ],
            locations: [
                { id: 10, areaId: 1, name: 'Theatre', type: kActivityType.Program },
                { id: 20, areaId: 2, name: 'Dealer Room', type: kActivityType.Program },
            ],
            activities: [
                { id: 100, title: 'Short Panel', type: kActivityType.Program, visible: true },
                { id: 101, title: 'All-Day Marathon', type: kActivityType.Program, visible: true },
                { id: 102, title: 'Dealer Room', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-05T14:00:00+02:00'),
                    endMs: ms('2026-06-05T15:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-05T10:00:00+02:00'),
                    endMs: ms('2026-06-05T14:00:00+02:00'),
                },
                {
                    id: 3,
                    activityId: 102,
                    locationId: 20,
                    startMs: ms('2026-06-05T10:00:00+02:00'),
                    endMs: ms('2026-06-05T12:00:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T11:00:00+02:00')).build();

        expect(view.days[0].ongoing.map(s => s.title)).toEqual([
            'Dealer Room',
            'All-Day Marathon',
        ]);
        expect(view.days[0].blocks.map(b => b.id)).toEqual([ 'afternoon' ]);
        // Current block (morning) is empty, so smart default falls back to first non-empty block.
        expect(view.defaultBlockId).toBe('afternoon');
    });

    it('includes active sessions started in an earlier block inside the current block', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Finished Morning Talk', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Carryover Workshop', type: kActivityType.Program, visible: true },
                { id: 102, title: 'Afternoon Panel', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-05T11:00:00+02:00'),
                    endMs: ms('2026-06-05T12:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-05T12:30:00+02:00'),
                    endMs: ms('2026-06-05T13:30:00+02:00'),
                },
                {
                    id: 3,
                    activityId: 102,
                    locationId: 10,
                    startMs: ms('2026-06-05T13:30:00+02:00'),
                    endMs: ms('2026-06-05T14:30:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T13:15:00+02:00')).build();

        const morning = view.days[0].blocks.find(b => b.id === 'morning');
        const afternoon = view.days[0].blocks.find(b => b.id === 'afternoon');

        expect(morning?.sessions.map(s => s.title)).toEqual([
            'Finished Morning Talk',
            'Carryover Workshop',
        ]);
        expect(afternoon?.sessions.map(s => s.title)).toEqual([
            'Carryover Workshop',
            'Afternoon Panel',
        ]);
        expect(view.defaultBlockId).toBe('now');
        expect(view.days[0].now?.blockId).toBe('afternoon');
        expect(view.days[0].now?.sessions.map(s => s.title)).toEqual([
            'Carryover Workshop',
            'Afternoon Panel',
        ]);
    });

    it('carries active sessions across the 04:00 logical day rollover', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Late Night Talk', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Overnight Screening', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-06T02:00:00+02:00'),
                    endMs: ms('2026-06-06T03:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-06T03:30:00+02:00'),
                    endMs: ms('2026-06-06T04:30:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-06T04:15:00+02:00')).build();

        expect(view.days.map(d => d.dateKey)).toEqual([ '2026-06-05', '2026-06-06' ]);
        expect(view.days[0].blocks.find(b => b.id === 'late-night')?.sessions.map(s => s.title))
            .toEqual([ 'Late Night Talk', 'Overnight Screening' ]);
        expect(view.days[1].blocks.find(b => b.id === 'morning')?.sessions.map(s => s.title))
            .toEqual([ 'Overnight Screening' ]);
        expect(view.defaultDayKey).toBe('2026-06-06');
        expect(view.defaultBlockId).toBe('now');
        expect(view.days[1].now?.blockId).toBe('morning');
        expect(view.days[1].now?.sessions.map(s => s.title)).toEqual([ 'Overnight Screening' ]);
    });

    it('includes next-block look-ahead up to 15 minutes when <= 1 hour remains', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Finished Talk', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Closing Panel', type: kActivityType.Program, visible: true },
                { id: 102, title: 'Evening Start', type: kActivityType.Program, visible: true },
                { id: 103, title: 'Evening +15m', type: kActivityType.Program, visible: true },
                { id: 104, title: 'Evening +16m', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-05T13:00:00+02:00'),
                    endMs: ms('2026-06-05T14:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-05T16:15:00+02:00'),
                    endMs: ms('2026-06-05T17:15:00+02:00'),
                },
                {
                    id: 3,
                    activityId: 102,
                    locationId: 10,
                    startMs: ms('2026-06-05T17:00:00+02:00'),
                    endMs: ms('2026-06-05T18:00:00+02:00'),
                },
                {
                    id: 4,
                    activityId: 103,
                    locationId: 10,
                    startMs: ms('2026-06-05T17:15:00+02:00'),
                    endMs: ms('2026-06-05T18:15:00+02:00'),
                },
                {
                    id: 5,
                    activityId: 104,
                    locationId: 10,
                    startMs: ms('2026-06-05T17:16:00+02:00'),
                    endMs: ms('2026-06-05T18:16:00+02:00'),
                },
            ],
        });

        // 61 minutes before 17:00: no look-ahead yet.
        const beforeTrigger = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T15:59:00+02:00')).build();
        expect(beforeTrigger.days[0].now?.lookahead).toEqual([]);
        expect(beforeTrigger.days[0].now?.lookaheadBlockLabel).toBeUndefined();

        // Exact 60-minute boundary (16:00): includes 17:00 and 17:15, excludes 17:16.
        const atTrigger = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T16:00:00+02:00')).build();
        expect(atTrigger.days[0].now?.sessions.map(s => s.title)).toEqual([ 'Closing Panel' ]);
        expect(atTrigger.days[0].now?.lookaheadBlockLabel).toBe('Evening');
        expect(atTrigger.days[0].now?.lookaheadStartTime).toBe('17:00');
        expect(atTrigger.days[0].now?.lookahead.map(s => s.title)).toEqual([
            'Evening Start',
            'Evening +15m',
        ]);
        expect(atTrigger.days[0].now?.count).toBe(3);

        // 10 minutes before 17:00: still excludes finished talk and keeps 17:00–17:15 look-ahead.
        const lateAfternoon = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T16:50:00+02:00')).build();
        expect(lateAfternoon.days[0].now?.sessions.map(s => s.title)).toEqual([ 'Closing Panel' ]);
        expect(lateAfternoon.days[0].now?.lookahead.map(s => s.title)).toEqual([
            'Evening Start',
            'Evening +15m',
        ]);
    });

    it('includes next-day Morning look-ahead across the 04:00 rollover', () => {
        const program = programFor({
            areas: [ { id: 1, name: 'Main Hall', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Stage', type: kActivityType.Program } ],
            activities: [
                { id: 100, title: 'Late Anime', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Early Yoga', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-06T02:00:00+02:00'),
                    endMs: ms('2026-06-06T03:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-06T04:15:00+02:00'),
                    endMs: ms('2026-06-06T05:00:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-06T03:30:00+02:00')).build();

        expect(view.defaultDayKey).toBe('2026-06-05');
        expect(view.defaultBlockId).toBe('now');
        expect(view.days[0].now?.sessions).toEqual([]);
        expect(view.days[0].now?.lookaheadBlockLabel).toBe('Morning');
        expect(view.days[0].now?.lookaheadStartTime).toBe('04:00');
        expect(view.days[0].now?.lookahead.map(s => s.title)).toEqual([ 'Early Yoga' ]);
        expect(view.days[0].now?.count).toBe(1);
    });

    it('filters ongoing spaces per overlapping time block and Now view', () => {
        const program = programFor({
            areas: [
                { id: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 2, name: 'Dealer Room', type: kActivityType.Program },
            ],
            locations: [
                { id: 10, areaId: 1, name: 'Main Stage', type: kActivityType.Program },
                { id: 20, areaId: 2, name: 'Dealer Hall', type: kActivityType.Program },
                { id: 21, areaId: 2, name: 'Game Room', type: kActivityType.Program },
                { id: 22, areaId: 2, name: 'Night Lounge', type: kActivityType.Program },
            ],
            activities: [
                { id: 100, title: 'Morning Talk', type: kActivityType.Program, visible: true },
                { id: 101, title: 'Afternoon Panel', type: kActivityType.Program, visible: true },
                { id: 102, title: 'Late Show', type: kActivityType.Program, visible: true },
                { id: 200, title: 'Dealer Room', type: kActivityType.Program, visible: true },
                { id: 201, title: 'Game Room', type: kActivityType.Program, visible: true },
                { id: 202, title: 'Night Lounge', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 1,
                    activityId: 100,
                    locationId: 10,
                    startMs: ms('2026-06-05T10:00:00+02:00'),
                    endMs: ms('2026-06-05T11:00:00+02:00'),
                },
                {
                    id: 2,
                    activityId: 101,
                    locationId: 10,
                    startMs: ms('2026-06-05T14:00:00+02:00'),
                    endMs: ms('2026-06-05T15:00:00+02:00'),
                },
                {
                    id: 3,
                    activityId: 102,
                    locationId: 10,
                    startMs: ms('2026-06-05T22:00:00+02:00'),
                    endMs: ms('2026-06-05T23:00:00+02:00'),
                },
                // Closed before Afternoon (10:00–13:00).
                {
                    id: 4,
                    activityId: 200,
                    locationId: 20,
                    startMs: ms('2026-06-05T10:00:00+02:00'),
                    endMs: ms('2026-06-05T13:00:00+02:00'),
                },
                // Open across Afternoon and Evening (12:00–19:00).
                {
                    id: 5,
                    activityId: 201,
                    locationId: 21,
                    startMs: ms('2026-06-05T12:00:00+02:00'),
                    endMs: ms('2026-06-05T19:00:00+02:00'),
                },
                // Opens later in Afternoon (15:00) and runs past midnight (02:00).
                {
                    id: 6,
                    activityId: 202,
                    locationId: 22,
                    startMs: ms('2026-06-05T15:00:00+02:00'),
                    endMs: ms('2026-06-06T02:00:00+02:00'),
                },
            ],
        });

        const view = new ProgrammeSchedule(
            program, kTimeZone, ms('2026-06-05T13:30:00+02:00')).build();

        const day = view.days[0];
        const morning = day.blocks.find(b => b.id === 'morning');
        const afternoon = day.blocks.find(b => b.id === 'afternoon');
        const lateNight = day.blocks.find(b => b.id === 'late-night');

        expect(morning?.ongoing.map(s => s.title)).toEqual([ 'Dealer Room', 'Game Room' ]);
        expect(afternoon?.ongoing.map(s => s.title)).toEqual([ 'Game Room', 'Night Lounge' ]);
        expect(lateNight?.ongoing.map(s => s.title)).toEqual([ 'Night Lounge' ]);

        // In Now at 13:30: Dealer Room is past, Game Room is active, Night Lounge starts at 15:00
        // (before 17:00 block boundary).
        expect(day.now?.ongoing.map(s => s.title)).toEqual([ 'Game Room', 'Night Lounge' ]);
        expect(day.now?.ongoing.every(s => s.ongoing === true)).toBe(true);
        expect(afternoon?.sessions.every(s => s.ongoing === undefined)).toBe(true);
    });
});
