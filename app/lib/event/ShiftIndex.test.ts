// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ProgramIndex } from './ProgramIndex';
import { ShiftIndex } from './ShiftIndex';

import { kActivityType } from '@lib/database';

const kProgram = new ProgramIndex({
    areas: [
        { id: 1, name: 'Main Hall', type: kActivityType.Program },
        { id: 2, name: 'Ops', type: kActivityType.Internal },
    ],
    locations: [
        { id: 10, areaId: 1, name: 'Main Entrance', type: kActivityType.Program },
        { id: 20, areaId: 2, name: 'Ops Desk', type: kActivityType.Internal },
    ],
    activities: [
        { id: 100, title: 'Entrance Control', type: kActivityType.Program, visible: true },
    ],
    timeslots: [
        { id: 1000, activityId: 100, locationId: 10, startMs: 0, endMs: 10_000 },
    ],
});

const kShiftsSlice = {
    shifts: [
        {
            id: 1,
            teamId: 5,
            categoryId: 1,
            categoryName: 'Stewarding',
            countsContribution: true,
            name: 'Entrance',
            excitement: 0.5,
            activityId: 100,
        },
        {
            id: 2,
            teamId: 5,
            categoryId: 2,
            categoryName: 'Backup',
            countsContribution: true,
            name: 'Backup Stewards',
            excitement: 0.2,
            locationId: 20,
        },
    ],
};

const kScheduleSlice = {
    assignments: [
        { id: 501, shiftId: 1, userId: 10, startMs: 1000, endMs: 2000 },
        { id: 502, shiftId: 1, userId: 11, startMs: 2000, endMs: 4000 },
        { id: 503, shiftId: 1, userId: 12, startMs: 2000, endMs: 4000 },
        { id: 504, shiftId: 1, userId: 13, startMs: 4000, endMs: 6000 },
        { id: 505, shiftId: 2, userId: 14, startMs: 2500, endMs: 4500 },
    ],
};

describe('ShiftIndex', () => {
    it('resolves location and area from both direct locationId and linked activityId', () => {
        const index = new ShiftIndex(kShiftsSlice, kScheduleSlice, kProgram);

        const entrance = index.getShift(1);
        expect(entrance?.locationId).toBe(10);
        expect(entrance?.areaId).toBe(1);
        expect(entrance?.isBackup).toBe(false);

        const backup = index.getShift(2);
        expect(backup?.locationId).toBe(20);
        expect(backup?.areaId).toBe(2);
        expect(backup?.isBackup).toBe(true);
    });

    it('supports filtered active assignment queries across shifts, locations, and areas', () => {
        const index = new ShiftIndex(kShiftsSlice, kScheduleSlice, kProgram);

        expect(index.getActiveAssignmentsAt(3000).map(a => a.userId)).toEqual([ 11, 12, 14 ]);
        expect(index.getActiveAssignmentsAt(3000, { shiftId: 1 }).map(a => a.userId))
            .toEqual([ 11, 12 ]);
        expect(index.getActiveAssignmentsAt(3000, { areaId: 2 }).map(a => a.userId))
            .toEqual([ 14 ]);
        expect(index.getActiveAssignmentsAt(3000, { locationId: 10 }).map(a => a.userId))
            .toEqual([ 11, 12 ]);
    });

    it('returns previous, active, and next relief waves for a shift', () => {
        const index = new ShiftIndex(kShiftsSlice, kScheduleSlice, kProgram);

        const handover = index.getShiftStateAt(1, 2500);
        expect(handover).toBeDefined();
        expect(handover!.previous.map(a => a.userId)).toEqual([ 10 ]);
        expect(handover!.active.map(a => a.userId)).toEqual([ 11, 12 ]);
        expect(handover!.next.map(a => a.userId)).toEqual([ 13 ]);
    });

    it('finds the next scheduled assignment for a volunteer after a given instant', () => {
        const index = new ShiftIndex(kShiftsSlice, kScheduleSlice, kProgram);

        expect(index.getNextAssignmentForVolunteer(10, 500)?.id).toBe(501);
        expect(index.getNextAssignmentForVolunteer(10, 1000)).toBeUndefined();
        expect(index.getNextAssignmentForVolunteer(999, 0)).toBeUndefined();
    });

    it('finds touching/overlapping assignments, colleagues, and relief across shifts and teams',
        () =>
    {
        const index = new ShiftIndex(
            {
                shifts: [
                    ...kShiftsSlice.shifts,
                    {
                        id: 3,
                        teamId: 6,
                        categoryId: 1,
                        categoryName: 'Security',
                        countsContribution: true,
                        name: 'Main Entrance Security',
                        excitement: 0.5,
                        activityId: 100,
                    },
                ],
            },
            {
                assignments: [
                    // Subject assignment on shift 1 (activity 100): [2000, 4000).
                    { id: 502, shiftId: 1, userId: 11, startMs: 2000, endMs: 4000 },
                    // Same volunteer on linked shift 3: must be ignored.
                    { id: 601, shiftId: 3, userId: 11, startMs: 2000, endMs: 4000 },
                    // Incoming back-to-back handoff on shift 1 touching at startMs = 2000.
                    { id: 501, shiftId: 1, userId: 10, startMs: 1000, endMs: 2000 },
                    // Same-shift colleague strictly inside [2000, 4000).
                    { id: 503, shiftId: 1, userId: 12, startMs: 2500, endMs: 3500 },
                    // Outgoing back-to-back relief on shift 1 touching at endMs = 4000.
                    { id: 504, shiftId: 1, userId: 13, startMs: 4000, endMs: 6000 },
                    // Non-touching gap assignments on shift 1: must be ignored.
                    { id: 508, shiftId: 1, userId: 19, startMs: 0, endMs: 1999 },
                    { id: 509, shiftId: 1, userId: 20, startMs: 4001, endMs: 5000 },
                    // Cross-team same-activity volunteer overlapping and continuing past endMs.
                    { id: 602, shiftId: 3, userId: 15, startMs: 3000, endMs: 5000 },
                    // Volunteer with multiple assignments: excluded earlier [2000, 2500) must not
                    // shadow visible [2800, 3200), and relief picks latest endMs [4000, 5500).
                    { id: 603, shiftId: 1, userId: 16, startMs: 2000, endMs: 2500 },
                    { id: 604, shiftId: 3, userId: 16, startMs: 2800, endMs: 3200 },
                    { id: 605, shiftId: 1, userId: 16, startMs: 3500, endMs: 4500 },
                    { id: 606, shiftId: 3, userId: 16, startMs: 4000, endMs: 5500 },
                    // Unlinked internal shift 2 (no activityId): isolated from activity 100.
                    { id: 701, shiftId: 2, userId: 14, startMs: 2500, endMs: 4500 },
                    { id: 702, shiftId: 2, userId: 17, startMs: 3000, endMs: 5000 },
                    { id: 703, shiftId: 2, userId: 18, startMs: 4500, endMs: 6000 },
                ],
            },
            kProgram);

        const subject = index.getAssignment(502)!;

        // Touching/overlapping includes incoming handoff (501) and outgoing relief (504),
        // cross-team same-activity assignments, and excludes self (601), gaps (508, 509),
        // and unlinked shift 2 (701..703).
        expect(index.getTouchingOrOverlappingAssignments(subject).map(a => a.id).sort())
            .toEqual([ 501, 503, 504, 602, 603, 604, 605, 606 ]);

        // Unfiltered colleagues and relief deduplicate by earliest startMs / latest endMs.
        const unfiltered = index.getColleaguesAndRelief(subject);
        expect(unfiltered.colleagues.map(a => [ a.userId, a.id ]).sort((a, b) => a[0] - b[0]))
            .toEqual([
                [ 12, 503 ],
                [ 15, 602 ],
                [ 16, 603 ],
            ]);
        expect(unfiltered.after.map(a => [ a.userId, a.id ]).sort((a, b) => a[0] - b[0]))
            .toEqual([
                [ 13, 504 ],
                [ 15, 602 ],
                [ 16, 606 ],
            ]);

        // Predicate evaluated prior to deduplication: excluding 603 surfaces 604 for user 16.
        const filtered = index.getColleaguesAndRelief(subject, other => other.id !== 603);
        expect(filtered.colleagues.map(a => [ a.userId, a.id ]).sort((a, b) => a[0] - b[0]))
            .toEqual([
                [ 12, 503 ],
                [ 15, 602 ],
                [ 16, 604 ],
            ]);

        // Internal shift without activityId still resolves same-shift colleagues and relief.
        const internal = index.getAssignment(701)!;
        const internalResult = index.getColleaguesAndRelief(internal);
        expect(internalResult.colleagues.map(a => a.userId).sort((a, b) => a - b))
            .toEqual([ 17 ]);
        expect(internalResult.after.map(a => a.userId).sort((a, b) => a - b))
            .toEqual([ 17, 18 ]);
    });

    it('indexes open shifts (unassigned and offered up) sorted by start time', () => {
        const index = new ShiftIndex(
            {
                shifts: [
                    ...kShiftsSlice.shifts,
                    {
                        id: 3,
                        teamId: 6,
                        categoryId: 1,
                        categoryName: 'Security',
                        countsContribution: true,
                        name: 'Security Gate',
                        excitement: 0.5,
                        activityId: 100,
                    },
                ],
            },
            {
                assignments: [
                    { id: 801, shiftId: 1, userId: undefined, available: true,
                        startMs: 4000, endMs: 5000 },
                    { id: 802, shiftId: 1, userId: 10, available: true,
                        startMs: 2000, endMs: 3000 },
                    { id: 803, shiftId: 3, userId: undefined, available: true,
                        startMs: 3000, endMs: 4000 },
                    { id: 804, shiftId: 1, userId: 11, available: false,
                        startMs: 2500, endMs: 3500 },
                ],
            },
            kProgram);

        // Unassigned rows are excluded from volunteer assignments, while offered-up rows remain.
        expect(index.getAllAssignments().map(a => a.id)).toEqual([ 802, 804 ]);
        expect(index.getActiveAssignmentsAt(4500)).toEqual([]);
        expect(index.getAssignmentsForVolunteer(10).map(a => a.id)).toEqual([ 802 ]);

        // Open shifts are strictly ordered by startMs.
        expect(index.getOpenShifts().map(s => s.id)).toEqual([ 802, 803, 801 ]);

        // Filtering by afterMs, teamIds, and excludeUserId works as expected.
        expect(index.getOpenShifts({ afterMs: 2000 }).map(s => s.id)).toEqual([ 803, 801 ]);
        expect(index.getOpenShifts({ teamIds: new Set([ 5 ]) }).map(s => s.id))
            .toEqual([ 802, 801 ]);
        expect(index.getOpenShifts({ excludeUserId: 10 }).map(s => s.id))
            .toEqual([ 803, 801 ]);
    });

    it('tracks available and offerRequestedMs on assignments and queries pending offers', () => {
        const index = new ShiftIndex(
            {
                shifts: [
                    ...kShiftsSlice.shifts,
                    {
                        id: 3,
                        teamId: 6,
                        categoryId: 1,
                        categoryName: 'Security',
                        countsContribution: true,
                        name: 'Security Gate',
                        excitement: 0.5,
                        activityId: 100,
                    },
                ],
            },
            {
                assignments: [
                    { id: 901, shiftId: 1, userId: 10, available: false,
                        offerRequestedMs: 100, startMs: 4000, endMs: 5000 },
                    { id: 902, shiftId: 3, userId: 11, available: false,
                        offerRequestedMs: 200, startMs: 2000, endMs: 3000 },
                    // Approved (available: true) should not appear in getPendingShiftOffers.
                    { id: 903, shiftId: 1, userId: 12, available: true,
                        offerRequestedMs: 150, startMs: 3000, endMs: 4000 },
                    // Normal assignment without offerRequestedMs.
                    { id: 904, shiftId: 1, userId: 13, available: false,
                        startMs: 5000, endMs: 6000 },
                ],
            },
            kProgram);

        expect(index.getAssignment(901)?.available).toBe(false);
        expect(index.getAssignment(901)?.offerRequestedMs).toBe(100);
        expect(index.getAssignment(903)?.available).toBe(true);
        expect(index.getAssignment(904)?.offerRequestedMs).toBeUndefined();

        expect(index.getPendingShiftOffers().map(a => a.id)).toEqual([ 902, 901 ]);
        expect(index.getPendingShiftOffers({ afterMs: 2000 }).map(a => a.id)).toEqual([ 901 ]);
        expect(index.getPendingShiftOffers({ teamIds: new Set([ 5 ]) }).map(a => a.id))
            .toEqual([ 901 ]);
    });

    it('parses shift demand windows and defaults missing demand to an empty array', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(ShiftIndex.parseDemand(null)).toEqual([]);
        expect(ShiftIndex.parseDemand('[]')).toEqual([]);
        expect(ShiftIndex.parseDemand('not-json')).toEqual([]);
        expect(warnSpy).toHaveBeenCalledTimes(1);

        const parsed = ShiftIndex.parseDemand(JSON.stringify([
            { start: '2026-06-13T09:00:00+02:00', end: '2026-06-13T18:00:00+02:00', volunteers: 2 },
            { start: '2026-06-13T18:00:00+02:00', end: '2026-06-13T18:00:00+02:00', volunteers: 2 },
            { start: '2026-06-13T19:00:00+02:00', end: '2026-06-13T18:00:00+02:00', volunteers: 1 },
        ]));

        expect(parsed).toEqual([
            {
                startMs: Temporal.Instant.from('2026-06-13T09:00:00+02:00').epochMilliseconds,
                endMs: Temporal.Instant.from('2026-06-13T18:00:00+02:00').epochMilliseconds,
                volunteers: 2,
            },
        ]);

        const index = new ShiftIndex(
            {
                shifts: [
                    kShiftsSlice.shifts[0],
                    { ...kShiftsSlice.shifts[1], demand: parsed },
                ],
            },
            { assignments: [] },
            kProgram);

        expect(index.getShift(1)?.demand).toEqual([]);
        expect(index.getShift(2)?.demand).toEqual(parsed);

        warnSpy.mockRestore();
    });
});
