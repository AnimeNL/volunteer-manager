// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventActivity, EventArea, EventLocation, EventShift, EventShiftAssignment,
    EventTimeslot, TimeInterval } from './Types';
import type { ProgramTimeslotFilter } from './ProgramIndex';
import type { ShiftIndex } from './ShiftIndex';
import { ProgramIndex, type ProgramSlice } from './ProgramIndex';

import { kActivityType } from '@lib/database';

/**
 * Deterministic offset for activity IDs synthesised from shifts that are not associated with an
 * AnPlan activity.
 */
export const kInternalActivityOffset = 15_000_000;

/**
 * Deterministic offset for timeslot IDs synthesised from scheduled shift assignments.
 */
const kInternalTimeslotOffset = 20_000_000;

/**
 * Per-`ShiftIndex` cache of derived `ScheduleProgram` instances. `ShiftIndex` is rebuilt whenever
 * the `program`, `shifts`, or `schedule` slices change (and reused when only `teams` or
 * `volunteers` change), so keying on it keeps cache invalidation exact with zero memory retention.
 */
const kScheduleProgramCache = new WeakMap<ShiftIndex, ScheduleProgram>();

/**
 * Merges overlapping or contiguous `[startMs, endMs)` intervals into minimal sorted windows.
 */
function mergeIntervals(intervals: readonly TimeInterval[]): TimeInterval[] {
    if (intervals.length <= 1)
        return intervals.map(interval => ({ startMs: interval.startMs, endMs: interval.endMs }));

    const sorted = [ ...intervals ].sort(
        (lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs);

    const merged: { startMs: number; endMs: number }[] = [
        { startMs: sorted[0].startMs, endMs: sorted[0].endMs },
    ];

    for (let index = 1; index < sorted.length; ++index) {
        const current = merged[merged.length - 1];
        const next = sorted[index];
        if (next.startMs <= current.endMs)
            current.endMs = Math.max(current.endMs, next.endMs);
        else
            merged.push({ startMs: next.startMs, endMs: next.endMs });
    }

    return merged;
}

/**
 * Schedule-facing view of an event's festival program that augments public AnPlan program
 * activities with synthetic activities for scheduled shifts that are not linked to a public
 * program activity (either unlinked shifts or shifts linked to internal/unscheduled activities).
 */
export class ScheduleProgram {
    readonly #index: ProgramIndex;
    readonly #shifts: ShiftIndex;
    readonly #shiftActivityIds: ReadonlyMap<number, number>;
    readonly #syntheticActivityIds: ReadonlySet<number>;

    constructor(
        index: ProgramIndex,
        shifts: ShiftIndex,
        shiftActivityIds: ReadonlyMap<number, number>,
        syntheticActivityIds: ReadonlySet<number>)
    {
        this.#index = index;
        this.#shifts = shifts;
        this.#shiftActivityIds = shiftActivityIds;
        this.#syntheticActivityIds = syntheticActivityIds;
    }

    getArea(areaId: number): EventArea | undefined {
        return this.#index.getArea(areaId);
    }

    getAreas(): readonly EventArea[] {
        return this.#index.getAreas({ programOnly: true });
    }

    getLocation(locationId: number): EventLocation | undefined {
        return this.#index.getLocation(locationId);
    }

    getLocations(areaId?: number): readonly EventLocation[] {
        return this.#index.getLocations(areaId, { programOnly: true });
    }

    getActivity(activityId: number): EventActivity | undefined {
        return this.#index.getActivity(activityId);
    }

    getActivities(): readonly EventActivity[] {
        return this.#index.getActivities({ programOnly: true });
    }

    getTimeslotsForLocation(locationId: number): readonly EventTimeslot[] {
        return this.#index.getTimeslotsForLocation(locationId, { programOnly: true });
    }

    /**
     * Returns the sole activity ID hosted at `locationId` when all of its program timeslots belong
     * to one activity, or `undefined` when the location is empty or hosts multiple activities.
     */
    getSingleActivityForLocation(locationId: number): number | undefined {
        const timeslots = this.getTimeslotsForLocation(locationId);
        const firstSlot = timeslots[0];
        if (!firstSlot)
            return undefined;

        return timeslots.every(slot => slot.activityId === firstSlot.activityId)
            ? firstSlot.activityId
            : undefined;
    }

    getTimeslotsForActivity(activityId: number): readonly EventTimeslot[] {
        return this.#index.getTimeslotsForActivity(activityId);
    }

    getActiveTimeslotsAt(
        timeMs: number,
        filter?: Omit<ProgramTimeslotFilter, 'programOnly'>): EventTimeslot[]
    {
        return this.#index.getActiveTimeslotsAt(timeMs, { ...filter, programOnly: true });
    }

    getOverlappingTimeslots(
        startMs: number,
        endMs: number,
        filter?: Omit<ProgramTimeslotFilter, 'programOnly'>): EventTimeslot[]
    {
        return this.#index.getOverlappingTimeslots(
            startMs, endMs, { ...filter, programOnly: true });
    }

    /**
     * Returns the program activity ID (real or synthetic) associated with `shiftId`, or `undefined`
     * when the shift is not represented on the program.
     */
    getActivityIdForShift(shiftId: number): number | undefined {
        return this.#shiftActivityIds.get(shiftId);
    }

    /**
     * Returns all shift definitions associated with `activityId`, resolving synthetic
     * shift-backed activity IDs back to their underlying shift.
     */
    getShiftsForActivity(activityId: number): readonly EventShift[] {
        if (activityId >= kInternalActivityOffset) {
            const shift = this.#shifts.getShift(activityId - kInternalActivityOffset);
            return shift ? [ shift ] : [];
        }

        return this.#shifts.getShifts({ activityId });
    }

    /**
     * Returns all scheduled shift assignments associated with `activityId`, resolving synthetic
     * shift-backed activity IDs back to their underlying shift.
     */
    getAssignmentsForActivity(activityId: number): readonly EventShiftAssignment[] {
        return activityId >= kInternalActivityOffset
            ? this.#shifts.getAssignmentsForShift(activityId - kInternalActivityOffset)
            : this.#shifts.getAssignmentsForActivity(activityId);
    }

    /**
     * Returns whether `activityId` was synthesised from scheduled shifts rather than sourced from
     * a public AnPlan program activity (covers both unlinked shifts and promoted internal ones).
     */
    isSyntheticActivity(activityId: number): boolean {
        return this.#syntheticActivityIds.has(activityId);
    }
}

interface SyntheticActivityEntry {
    title: string;
    intervalsByLocation: Map<number, TimeInterval[]>;
}

/**
 * Collects shift-backed activities for scheduled shifts that are not already covered by a public
 * AnPlan program activity, returning both the shift->activity mapping and the grouped intervals.
 */
function collectSyntheticActivities(
    program: ProgramIndex,
    shifts: ShiftIndex,
    existingProgramActivityIds: ReadonlySet<number>): {
    shiftActivityIds: Map<number, number>;
    syntheticActivities: Map<number, SyntheticActivityEntry>;
} {
    const fallbackLocationId =
        program.getLocations(undefined, { programOnly: true })[0]?.id ??
        program.getLocations()[0]?.id;

    const shiftActivityIds = new Map<number, number>();
    const syntheticActivities = new Map<number, SyntheticActivityEntry>();

    for (const shift of shifts.getShifts()) {
        if (shift.activityId !== undefined && existingProgramActivityIds.has(shift.activityId)) {
            shiftActivityIds.set(shift.id, shift.activityId);
            continue;
        }

        const assignments = shifts.getAssignmentsForShift(shift.id);
        if (!assignments.length)
            continue;

        const locationId = shift.locationId !== undefined && program.getLocation(shift.locationId)
            ? shift.locationId
            : fallbackLocationId;
        if (locationId === undefined)
            continue;

        const activityId = shift.activityId ?? (kInternalActivityOffset + shift.id);
        shiftActivityIds.set(shift.id, activityId);

        let entry = syntheticActivities.get(activityId);
        if (!entry) {
            const existingActivity = shift.activityId !== undefined
                ? program.getActivity(shift.activityId)
                : undefined;

            entry = {
                title: existingActivity?.title ?? shift.name,
                intervalsByLocation: new Map(),
            };
            syntheticActivities.set(activityId, entry);
        }

        let locationIntervals = entry.intervalsByLocation.get(locationId);
        if (!locationIntervals) {
            locationIntervals = [];
            entry.intervalsByLocation.set(locationId, locationIntervals);
        }

        for (const assignment of assignments)
            locationIntervals.push({ startMs: assignment.startMs, endMs: assignment.endMs });
    }

    return { shiftActivityIds, syntheticActivities };
}

/**
 * Builds or retrieves the cached `ScheduleProgram` for `program` and `shifts`.
 */
export function getScheduleProgram(program: ProgramIndex, shifts: ShiftIndex): ScheduleProgram {
    const cached = kScheduleProgramCache.get(shifts);
    if (cached)
        return cached;

    const existingProgramActivityIds = new Set<number>();
    const activities: ProgramSlice['activities'][number][] = [];
    const timeslots: ProgramSlice['timeslots'][number][] = [];

    for (const activity of program.getActivities({ programOnly: true })) {
        const activityTimeslots = program.getTimeslotsForActivity(activity.id);
        if (!activityTimeslots.length)
            continue;

        existingProgramActivityIds.add(activity.id);
        activities.push({
            id: activity.id,
            title: activity.title,
            type: kActivityType.Program,
            visible: activity.visible,
            adultsOnly: activity.adultsOnly,
        });

        for (const slot of activityTimeslots) {
            timeslots.push({
                id: slot.id,
                activityId: slot.activityId,
                locationId: slot.locationId,
                startMs: slot.startMs,
                endMs: slot.endMs,
            });
        }
    }

    const { shiftActivityIds, syntheticActivities } =
        collectSyntheticActivities(program, shifts, existingProgramActivityIds);

    for (const [ activityId, entry ] of syntheticActivities) {
        activities.push({
            id: activityId,
            title: entry.title,
            type: kActivityType.Program,
            visible: false,
        });

        let timeslotId = kInternalTimeslotOffset + activityId * 10_000;
        const sortedLocations = [ ...entry.intervalsByLocation.entries() ]
            .sort(([ lhs ], [ rhs ]) => lhs - rhs);

        for (const [ locationId, intervals ] of sortedLocations) {
            for (const merged of mergeIntervals(intervals)) {
                timeslots.push({
                    id: timeslotId++,
                    activityId,
                    locationId,
                    startMs: merged.startMs,
                    endMs: merged.endMs,
                });
            }
        }
    }

    const index = new ProgramIndex({
        areas: program.getAreas(),
        locations: program.getLocations(),
        activities,
        timeslots,
    });

    const scheduleProgram = new ScheduleProgram(
        index, shifts, shiftActivityIds, new Set(syntheticActivities.keys()));
    kScheduleProgramCache.set(shifts, scheduleProgram);
    return scheduleProgram;
}
