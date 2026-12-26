// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import type { EventOpenShift, EventShift, EventShiftAssignment, EventShiftDemand,
    ShiftStateAtTime } from './Types';
import type { ProgramIndex } from './ProgramIndex';
import type { ShiftCategoryTone } from '@lib/database';
import { IntervalIndex } from './IntervalIndex';

import { kTemporalZonedDateTime } from '@lib/ZodHelpers';

/**
 * Zod schema validating an individual shift demand entry stored in `tShifts.shiftDemand`.
 */
const kShiftDemandEntry = z.object({
    start: kTemporalZonedDateTime,
    end: kTemporalZonedDateTime,
    volunteers: z.number().min(1),
});

/**
 * Raw shift definitions loaded from `tShifts` + `tShiftsCategories`.
 */
export interface ShiftsSlice {
    readonly shifts: readonly {
        readonly id: number;
        readonly teamId: number;
        readonly categoryId: number;
        readonly categoryName: string;
        readonly categoryTone?: ShiftCategoryTone;
        readonly countsContribution: boolean;
        readonly name: string;
        readonly description?: string;
        readonly colour?: string;
        readonly demand?: readonly EventShiftDemand[];
        readonly excitement: number;
        readonly hideColleagues?: boolean;
        readonly activityId?: number;
        readonly locationId?: number;
    }[];
}

/**
 * Raw scheduled shift rows loaded from `tSchedule`.
 */
export interface ScheduleSlice {
    readonly assignments: readonly {
        readonly id: number;
        readonly shiftId: number;
        readonly userId?: number;
        readonly available?: boolean;
        readonly offerRequestedMs?: number;
        readonly startMs: number;
        readonly endMs: number;
    }[];
}

/**
 * Optional filter criteria for shift assignment interval queries.
 */
export interface ShiftAssignmentFilter {
    readonly shiftId?: number;
    readonly teamId?: number;
    readonly activityId?: number;
    readonly locationId?: number;
    readonly areaId?: number;
}

/**
 * Immutable index of an event's shifts and scheduled shift assignments, optimised for O(1)
 * lookups by ID, O(log N + k) time-interval queries, and shift handover/relief inspection.
 */
export class ShiftIndex {
    readonly #shifts = new Map<number, EventShift>();
    readonly #allShifts: readonly EventShift[];
    readonly #shiftsByTeam = new Map<number, readonly EventShift[]>();
    readonly #shiftsByActivity = new Map<number, readonly EventShift[]>();
    readonly #shiftsByLocation = new Map<number, readonly EventShift[]>();

    readonly #assignments = new Map<number, EventShiftAssignment>();
    readonly #allAssignments: IntervalIndex<EventShiftAssignment>;
    readonly #assignmentsByShift = new Map<number, IntervalIndex<EventShiftAssignment>>();
    readonly #assignmentsByUser = new Map<number, readonly EventShiftAssignment[]>();
    readonly #assignmentsByActivity = new Map<number, IntervalIndex<EventShiftAssignment>>();
    readonly #assignmentsByLocation = new Map<number, IntervalIndex<EventShiftAssignment>>();
    readonly #assignmentsByArea = new Map<number, IntervalIndex<EventShiftAssignment>>();
    readonly #openShifts: EventOpenShift[] = [];

    /**
     * Parses a raw JSON `shift_demand` database column into valid epoch-millisecond demand windows.
     * Invalid or malformed payloads return an empty array without throwing.
     */
    static parseDemand(raw?: string | null): EventShiftDemand[] {
        if (!raw || raw.length <= 2)
            return [];

        try {
            const parsed = z.array(kShiftDemandEntry).parse(JSON.parse(raw));
            const demand: EventShiftDemand[] = [];

            for (const entry of parsed) {
                const startMs = entry.start.epochMilliseconds;
                const endMs = entry.end.epochMilliseconds;
                if (endMs > startMs)
                    demand.push({ startMs, endMs, volunteers: entry.volunteers });
            }

            return demand;
        } catch (error) {
            console.warn('Invalid shift demand seen:', error);
            return [];
        }
    }

    constructor(
        shiftsSlice: ShiftsSlice,
        scheduleSlice: ScheduleSlice,
        program: ProgramIndex)
    {
        this.#allShifts = this.#indexShifts(shiftsSlice, program);
        this.#allAssignments = this.#indexAssignments(scheduleSlice);
    }

    getShift(shiftId: number): EventShift | undefined {
        return this.#shifts.get(shiftId);
    }

    getShifts(filter?: {
        teamId?: number;
        activityId?: number;
        locationId?: number;
    }): readonly EventShift[] {
        if (!filter)
            return this.#allShifts;

        let base: readonly EventShift[];
        if (filter.activityId !== undefined)
            base = this.#shiftsByActivity.get(filter.activityId) ?? [];
        else if (filter.locationId !== undefined)
            base = this.#shiftsByLocation.get(filter.locationId) ?? [];
        else if (filter.teamId !== undefined)
            base = this.#shiftsByTeam.get(filter.teamId) ?? [];
        else
            return this.#allShifts;

        return base.filter(shift => {
            if (filter.teamId !== undefined && shift.teamId !== filter.teamId)
                return false;
            if (filter.activityId !== undefined && shift.activityId !== filter.activityId)
                return false;
            if (filter.locationId !== undefined && shift.locationId !== filter.locationId)
                return false;

            return true;
        });
    }

    getAssignment(scheduleId: number): EventShiftAssignment | undefined {
        return this.#assignments.get(scheduleId);
    }

    getAllAssignments(): readonly EventShiftAssignment[] {
        return this.#allAssignments.all;
    }

    /**
     * Returns open shifts (unassigned or offered up for grabs), strictly ordered by start time.
     */
    getOpenShifts(filter?: {
        teamIds?: ReadonlySet<number>;
        afterMs?: number;
        excludeUserId?: number;
    }): readonly EventOpenShift[] {
        if (!filter)
            return this.#openShifts;

        return this.#openShifts.filter(shift => {
            if (filter.afterMs !== undefined && shift.startMs <= filter.afterMs)
                return false;
            if (filter.teamIds !== undefined && !filter.teamIds.has(shift.teamId))
                return false;
            if (filter.excludeUserId !== undefined && shift.userId === filter.excludeUserId)
                return false;

            return true;
        });
    }

    getAssignmentsForShift(shiftId: number): readonly EventShiftAssignment[] {
        return this.#assignmentsByShift.get(shiftId)?.all ?? [];
    }

    getAssignmentsForVolunteer(userId: number): readonly EventShiftAssignment[] {
        return this.#assignmentsByUser.get(userId) ?? [];
    }

    /**
     * Returns the earliest scheduled assignment for `userId` starting strictly after `timeMs`, or
     * `undefined` when no upcoming assignment exists.
     */
    getNextAssignmentForVolunteer(
        userId: number, timeMs: number): EventShiftAssignment | undefined
    {
        const assignments = this.#assignmentsByUser.get(userId);
        if (!assignments)
            return undefined;

        for (const assignment of assignments) {
            if (assignment.startMs > timeMs)
                return assignment;
        }

        return undefined;
    }

    getAssignmentsForActivity(activityId: number): readonly EventShiftAssignment[] {
        return this.#assignmentsByActivity.get(activityId)?.all ?? [];
    }

    getAssignmentsForLocation(locationId: number): readonly EventShiftAssignment[] {
        return this.#assignmentsByLocation.get(locationId)?.all ?? [];
    }

    /**
     * Returns assigned shifts with a pending volunteer offer request (`offerRequestedMs !==
     * undefined && !available`), optionally filtered by `afterMs` and `teamIds`, sorted by
     * `startMs` ascending.
     */
    getPendingShiftOffers(options?: {
        afterMs?: number;
        teamIds?: ReadonlySet<number>;
    }): EventShiftAssignment[] {
        const afterMs = options?.afterMs;
        const teamIds = options?.teamIds;
        const offers: EventShiftAssignment[] = [];

        for (const assignment of this.#allAssignments.all) {
            if (assignment.offerRequestedMs === undefined || assignment.available)
                continue;
            if (afterMs !== undefined && assignment.startMs <= afterMs)
                continue;
            if (teamIds && !teamIds.has(assignment.teamId))
                continue;

            offers.push(assignment);
        }

        offers.sort((lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs ||
            lhs.id - rhs.id);
        return offers;
    }

    /**
     * Returns all shift assignments active at `timeMs`, optionally narrowed by `filter`.
     */
    getActiveAssignmentsAt(
        timeMs: number, filter?: ShiftAssignmentFilter): EventShiftAssignment[]
    {
        const index = this.#selectAssignmentIndex(filter);
        if (!index)
            return [];

        return this.#filterAssignments(index.at(timeMs), filter);
    }

    /**
     * Returns all shift assignments overlapping `[startMs, endMs)`, optionally narrowed by
     * `filter`.
     */
    getOverlappingAssignments(
        startMs: number, endMs: number, filter?: ShiftAssignmentFilter): EventShiftAssignment[]
    {
        const index = this.#selectAssignmentIndex(filter);
        if (!index)
            return [];

        return this.#filterAssignments(index.overlapping(startMs, endMs), filter);
    }

    /**
     * Returns all distinct scheduled assignments for other volunteers on the same shift or same
     * linked program activity that overlap or touch `assignment` back-to-back (`other.startMs <=
     * assignment.endMs && assignment.startMs <= other.endMs`).
     */
    getTouchingOrOverlappingAssignments(
        assignment: EventShiftAssignment): EventShiftAssignment[]
    {
        const candidates = new Map<number, EventShiftAssignment>();
        const queryStartMs = assignment.startMs - 1;
        const queryEndMs = assignment.endMs + 1;

        for (const candidate of this.getOverlappingAssignments(
            queryStartMs, queryEndMs, { shiftId: assignment.shiftId }))
        {
            if (candidate.userId !== assignment.userId &&
                candidate.startMs <= assignment.endMs &&
                assignment.startMs <= candidate.endMs)
            {
                candidates.set(candidate.id, candidate);
            }
        }

        if (assignment.activityId !== undefined) {
            for (const candidate of this.getOverlappingAssignments(
                queryStartMs, queryEndMs, { activityId: assignment.activityId }))
            {
                if (candidate.userId !== assignment.userId &&
                    candidate.startMs <= assignment.endMs &&
                    assignment.startMs <= candidate.endMs)
                {
                    candidates.set(candidate.id, candidate);
                }
            }
        }

        return [ ...candidates.values() ];
    }

    /**
     * Returns deduplicated colleague and post-shift relief assignments for `assignment`:
     * - `colleagues`: overlapping assignments (`startMs < assignment.endMs && assignment.startMs <
     *   endMs`), keeping the earliest `startMs` per volunteer;
     * - `after`: assignments continuing past `assignment.endMs` (`startMs <= assignment.endMs &&
     *   endMs > assignment.endMs`), keeping the latest `endMs` per volunteer.
     *
     * When `predicate` is supplied, it is evaluated before per-volunteer deduplication so an
     * excluded assignment never shadows a visible one for the same volunteer.
     */
    getColleaguesAndRelief(
        assignment: EventShiftAssignment,
        predicate?: (other: EventShiftAssignment) => boolean): {
        after: EventShiftAssignment[];
        colleagues: EventShiftAssignment[];
    } {
        const colleagueByUser = new Map<number, EventShiftAssignment>();
        const afterByUser = new Map<number, EventShiftAssignment>();

        for (const other of this.getTouchingOrOverlappingAssignments(assignment)) {
            if (predicate && !predicate(other))
                continue;

            if (other.startMs < assignment.endMs && assignment.startMs < other.endMs) {
                const existing = colleagueByUser.get(other.userId);
                if (!existing || other.startMs < existing.startMs)
                    colleagueByUser.set(other.userId, other);
            }

            if (other.startMs <= assignment.endMs && other.endMs > assignment.endMs) {
                const existing = afterByUser.get(other.userId);
                if (!existing || other.endMs > existing.endMs)
                    afterByUser.set(other.userId, other);
            }
        }

        return {
            after: [ ...afterByUser.values() ],
            colleagues: [ ...colleagueByUser.values() ],
        };
    }

    /**
     * Returns the shift-level handover snapshot at `timeMs`: currently active assignments, the
     * most recently concluded assignment wave (`previous`), and the soonest upcoming wave (`next`).
     */
    getShiftStateAt(shiftId: number, timeMs: number): ShiftStateAtTime | undefined {
        const shift = this.#shifts.get(shiftId);
        if (!shift)
            return undefined;

        const index = this.#assignmentsByShift.get(shiftId);
        if (!index)
            return { shift, active: [], previous: [], next: [] };

        const active = index.at(timeMs);
        const all = index.all;

        let latestPastEndMs = -Infinity;
        let earliestFutureStartMs = Infinity;

        for (const assignment of all) {
            if (assignment.endMs <= timeMs && assignment.endMs > latestPastEndMs)
                latestPastEndMs = assignment.endMs;
            if (assignment.startMs > timeMs && assignment.startMs < earliestFutureStartMs)
                earliestFutureStartMs = assignment.startMs;
        }

        const previous = latestPastEndMs !== -Infinity
            ? all.filter(assignment => assignment.endMs === latestPastEndMs)
            : [];
        const next = earliestFutureStartMs !== Infinity
            ? all.filter(assignment => assignment.startMs === earliestFutureStartMs)
            : [];

        return { shift, active, previous, next };
    }

    /**
     * Returns the earliest shift assignment start or end boundary strictly greater than `timeMs`.
     */
    getNextTransitionAfter(timeMs: number): number | undefined {
        return this.#allAssignments.nextTransitionAfter(timeMs);
    }

    /**
     * Approximate heap footprint in bytes for cache diagnostics reporting.
     */
    estimateByteSize(): number {
        return this.#shifts.size * 320 +
            this.#assignments.size * 192 +
            this.#openShifts.length * 160;
    }

    #indexShifts(shiftsSlice: ShiftsSlice, program: ProgramIndex): EventShift[] {
        const shiftsByTeam = new Map<number, EventShift[]>();
        const shiftsByActivity = new Map<number, EventShift[]>();
        const shiftsByLocation = new Map<number, EventShift[]>();
        const allShifts: EventShift[] = [];

        for (const rawShift of shiftsSlice.shifts) {
            const locationId = rawShift.locationId ?? (
                rawShift.activityId !== undefined
                    ? program.getActivityLocationId(rawShift.activityId)
                    : undefined);
            const areaId = locationId !== undefined
                ? program.getLocation(locationId)?.areaId
                : undefined;

            const shift: EventShift = {
                id: rawShift.id,
                teamId: rawShift.teamId,
                categoryId: rawShift.categoryId,
                categoryName: rawShift.categoryName,
                categoryTone: rawShift.categoryTone,
                countsContribution: rawShift.countsContribution,
                name: rawShift.name,
                description: rawShift.description,
                colour: rawShift.colour,
                demand: rawShift.demand ?? [],
                excitement: rawShift.excitement,
                activityId: rawShift.activityId,
                locationId,
                areaId,
                isBackup: rawShift.name.startsWith('Backup'),
                hideColleagues: !!rawShift.hideColleagues,
            };

            this.#shifts.set(shift.id, shift);
            allShifts.push(shift);
            this.#appendToMap(shiftsByTeam, shift.teamId, shift);

            if (shift.activityId !== undefined)
                this.#appendToMap(shiftsByActivity, shift.activityId, shift);
            if (shift.locationId !== undefined)
                this.#appendToMap(shiftsByLocation, shift.locationId, shift);
        }

        allShifts.sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));

        for (const [ teamId, list ] of shiftsByTeam) {
            list.sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));
            this.#shiftsByTeam.set(teamId, list);
        }
        for (const [ activityId, list ] of shiftsByActivity)
            this.#shiftsByActivity.set(activityId, list);
        for (const [ locationId, list ] of shiftsByLocation)
            this.#shiftsByLocation.set(locationId, list);

        return allShifts;
    }

    #indexAssignments(scheduleSlice: ScheduleSlice): IntervalIndex<EventShiftAssignment> {
        const assignmentsByShift = new Map<number, EventShiftAssignment[]>();
        const assignmentsByUser = new Map<number, EventShiftAssignment[]>();
        const assignmentsByActivity = new Map<number, EventShiftAssignment[]>();
        const assignmentsByLocation = new Map<number, EventShiftAssignment[]>();
        const assignmentsByArea = new Map<number, EventShiftAssignment[]>();
        const allAssignments: EventShiftAssignment[] = [];

        for (const raw of scheduleSlice.assignments) {
            const shift = this.#shifts.get(raw.shiftId);
            if (!shift || raw.endMs <= raw.startMs)
                continue;

            if (raw.available) {
                this.#openShifts.push({
                    id: raw.id,
                    shiftId: shift.id,
                    userId: raw.userId,
                    teamId: shift.teamId,
                    activityId: shift.activityId,
                    locationId: shift.locationId,
                    areaId: shift.areaId,
                    startMs: raw.startMs,
                    endMs: raw.endMs,
                });
            }

            if (raw.userId === undefined)
                continue;

            const assignment: EventShiftAssignment = {
                id: raw.id,
                shiftId: shift.id,
                userId: raw.userId,
                teamId: shift.teamId,
                activityId: shift.activityId,
                locationId: shift.locationId,
                areaId: shift.areaId,
                available: !!raw.available,
                offerRequestedMs: raw.offerRequestedMs,
                startMs: raw.startMs,
                endMs: raw.endMs,
            };

            this.#assignments.set(assignment.id, assignment);
            allAssignments.push(assignment);

            this.#appendToMap(assignmentsByShift, assignment.shiftId, assignment);
            this.#appendToMap(assignmentsByUser, assignment.userId, assignment);

            if (assignment.activityId !== undefined)
                this.#appendToMap(assignmentsByActivity, assignment.activityId, assignment);
            if (assignment.locationId !== undefined)
                this.#appendToMap(assignmentsByLocation, assignment.locationId, assignment);
            if (assignment.areaId !== undefined)
                this.#appendToMap(assignmentsByArea, assignment.areaId, assignment);
        }

        for (const [ shiftId, list ] of assignmentsByShift)
            this.#assignmentsByShift.set(shiftId, new IntervalIndex(list));

        for (const [ userId, list ] of assignmentsByUser) {
            list.sort((lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs);
            this.#assignmentsByUser.set(userId, list);
        }

        for (const [ activityId, list ] of assignmentsByActivity)
            this.#assignmentsByActivity.set(activityId, new IntervalIndex(list));
        for (const [ locationId, list ] of assignmentsByLocation)
            this.#assignmentsByLocation.set(locationId, new IntervalIndex(list));
        for (const [ areaId, list ] of assignmentsByArea)
            this.#assignmentsByArea.set(areaId, new IntervalIndex(list));

        this.#openShifts.sort(
            (lhs, rhs) => lhs.startMs - rhs.startMs || lhs.endMs - rhs.endMs || lhs.id - rhs.id);

        return new IntervalIndex(allAssignments);
    }

    #appendToMap<K, V>(map: Map<K, V[]>, key: K, value: V): void {
        const existing = map.get(key);
        if (existing)
            existing.push(value);
        else
            map.set(key, [ value ]);
    }

    #selectAssignmentIndex(
        filter?: ShiftAssignmentFilter): IntervalIndex<EventShiftAssignment> | undefined
    {
        if (filter?.shiftId !== undefined)
            return this.#assignmentsByShift.get(filter.shiftId);
        if (filter?.activityId !== undefined)
            return this.#assignmentsByActivity.get(filter.activityId);
        if (filter?.locationId !== undefined)
            return this.#assignmentsByLocation.get(filter.locationId);
        if (filter?.areaId !== undefined)
            return this.#assignmentsByArea.get(filter.areaId);

        return this.#allAssignments;
    }

    #filterAssignments(
        assignments: EventShiftAssignment[], filter?: ShiftAssignmentFilter): EventShiftAssignment[]
    {
        if (!filter)
            return assignments;

        return assignments.filter(assignment => {
            if (filter.shiftId !== undefined && assignment.shiftId !== filter.shiftId)
                return false;
            if (filter.teamId !== undefined && assignment.teamId !== filter.teamId)
                return false;
            if (filter.activityId !== undefined && assignment.activityId !== filter.activityId)
                return false;
            if (filter.locationId !== undefined && assignment.locationId !== filter.locationId)
                return false;
            if (filter.areaId !== undefined && assignment.areaId !== filter.areaId)
                return false;

            return true;
        });
    }
}
