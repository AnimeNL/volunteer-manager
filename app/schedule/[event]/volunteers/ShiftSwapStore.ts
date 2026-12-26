// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { CachedEvent } from '@lib/cache';
import type { EventState } from '@lib/event';
import { formatTimeRange, toEventTime } from '../lib/programTime';
import { resolveTeamScheduleUrl } from './shiftMutationDb';
import db, { kScheduleSwapStatus, tScheduleSwaps } from '@lib/database';

/**
 * Pending outgoing shift-swap invite initiated by the signed-in volunteer.
 */
export interface PendingShiftSwap {
    swapId: number;
    swapUrl: string;
    targetName: string;
    targetShiftLabel: string;
}

/**
 * Pending incoming shift-swap invite addressed to the signed-in volunteer.
 */
export interface IncomingShiftSwap {
    requesterAvatar?: string;
    requesterFirstName: string;
    requesterName: string;
    requesterShiftName: string;
    requesterShiftTime: string;
    swapId: number;
    swapToken: string;
    targetShiftName: string;
    targetShiftTime: string;
    targetStartMs: number;
    teamId: number;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
}

interface PendingShiftSwapRecord {
    requesterScheduleId: number;
    requesterUserId: number;
    targetScheduleId: number;
    targetUserId: number;
}

interface ActivePendingOutgoingRow extends PendingShiftSwapRecord {
    swapId: number;
    swapToken: string;
    teamId: number;
}

/**
 * Encapsulates shift-swap liveness evaluation and pending outgoing swap lookups for an event at
 * a given point in time.
 */
export class ShiftSwapStore {
    readonly #event: CachedEvent;
    readonly #eventState: EventState;
    readonly #nowMs: number;

    constructor(event: CachedEvent, eventState: EventState, nowMs: number) {
        this.#event = event;
        this.#eventState = eventState;
        this.#nowMs = nowMs;
    }

    /**
     * Returns whether `userId` has another scheduled assignment overlapping `[startMs, endMs)`,
     * excluding `excludeScheduleId` (the assignment being given up in the swap).
     */
    static hasOverlappingAssignment(
        eventState: EventState,
        userId: number,
        startMs: number,
        endMs: number,
        excludeScheduleId: number,
    ): boolean {
        return eventState.shifts.getAssignmentsForVolunteer(userId).some(assignment =>
            assignment.id !== excludeScheduleId &&
            assignment.startMs < endMs &&
            assignment.endMs > startMs);
    }

    /**
     * Resolves both live assignments and shifts for a pending swap if it is still valid, not
     * started, not offered for cover, and overlap-free; otherwise returns `undefined`.
     */
    #resolveActiveSwap(swap: PendingShiftSwapRecord) {
        const req = this.#eventState.shifts.getAssignment(swap.requesterScheduleId);
        const tgt = this.#eventState.shifts.getAssignment(swap.targetScheduleId);
        if (!req || !tgt ||
            req.userId !== swap.requesterUserId || tgt.userId !== swap.targetUserId ||
            req.startMs <= this.#nowMs || tgt.startMs <= this.#nowMs ||
            req.available || req.offerRequestedMs !== undefined ||
            tgt.available || tgt.offerRequestedMs !== undefined)
        {
            return undefined;
        }

        const reqShift = this.#eventState.shifts.getShift(req.shiftId);
        const tgtShift = this.#eventState.shifts.getShift(tgt.shiftId);
        if (!reqShift || !tgtShift)
            return undefined;

        if (ShiftSwapStore.hasOverlappingAssignment(
            this.#eventState, swap.requesterUserId, tgt.startMs, tgt.endMs, req.id) ||
            ShiftSwapStore.hasOverlappingAssignment(
                this.#eventState, swap.targetUserId, req.startMs, req.endMs, tgt.id))
        {
            return undefined;
        }

        return { req, reqShift, tgt, tgtShift };
    }

    /**
     * Returns whether a pending swap is still live in `eventState`: both assignments and shifts
     * exist, ownership has not changed, neither shift has started yet, and neither volunteer has
     * another assignment overlapping the shift they would take.
     */
    isPendingSwapActive(swap: PendingShiftSwapRecord): boolean {
        return this.#resolveActiveSwap(swap) !== undefined;
    }

    /**
     * Loads a single shift-swap invite row scoped to `eventId` and `token`.
     */
    static getByToken(eventId: number, token: string) {
        return db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.swapToken.equals(token)
                .and(tScheduleSwaps.eventId.equals(eventId)))
            .select({
                requesterScheduleId: tScheduleSwaps.requesterScheduleId,
                requesterUserId: tScheduleSwaps.requesterUserId,
                status: tScheduleSwaps.swapStatus,
                swapId: tScheduleSwaps.swapId,
                targetScheduleId: tScheduleSwaps.targetScheduleId,
                targetUserId: tScheduleSwaps.targetUserId,
                teamId: tScheduleSwaps.teamId,
            })
            .executeSelectNoneOrOne();
    }

    /**
     * Queries pending incoming or outgoing swap rows for `userId` and filters out any whose shifts
     * have started, been removed, or changed ownership.
     */
    async #selectPendingRows(
        role: 'incoming' | 'outgoing', userId: number): Promise<ActivePendingOutgoingRow[]>
    {
        const userColumn = role === 'outgoing'
            ? tScheduleSwaps.requesterUserId
            : tScheduleSwaps.targetUserId;

        return db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.eventId.equals(this.#event.id)
                .and(userColumn.equals(userId))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .select({
                requesterScheduleId: tScheduleSwaps.requesterScheduleId,
                requesterUserId: tScheduleSwaps.requesterUserId,
                swapId: tScheduleSwaps.swapId,
                swapToken: tScheduleSwaps.swapToken,
                targetScheduleId: tScheduleSwaps.targetScheduleId,
                targetUserId: tScheduleSwaps.targetUserId,
                teamId: tScheduleSwaps.teamId,
            })
            .executeSelectMany();
    }

    /**
     * Loads active pending outgoing shift swaps for `userId`, keyed by `requesterScheduleId`,
     * including shareable invite URLs and formatted target shift labels.
     */
    async getPendingOutgoingSwaps(userId: number): Promise<Map<number, PendingShiftSwap>> {
        const rows = await this.#selectPendingRows('outgoing', userId);
        const map = new Map<number, PendingShiftSwap>();

        for (const row of rows) {
            const active = this.#resolveActiveSwap(row);
            if (!active)
                continue;

            const time = formatTimeRange(
                toEventTime(active.tgt.startMs, this.#eventState.timeZone),
                toEventTime(active.tgt.endMs, this.#eventState.timeZone),
                { includeDay: true });

            map.set(row.requesterScheduleId, {
                swapId: row.swapId,
                swapUrl: await resolveTeamScheduleUrl(
                    row.teamId, this.#event.slug, `/schedule/swap/${row.swapToken}`),
                targetName:
                    this.#eventState.volunteers.getVolunteer(row.targetUserId)?.name ??
                        'your teammate',
                targetShiftLabel: `${active.tgtShift.name} (${time})`,
            });
        }

        return map;
    }

    /**
     * Returns whether `userId` has an active pending outgoing shift swap for `scheduleId`.
     */
    async hasPendingOutgoingSwap(userId: number, scheduleId: number): Promise<boolean> {
        const rows = await this.#selectPendingRows('outgoing', userId);
        return rows.some(row =>
            row.requesterScheduleId === scheduleId && this.isPendingSwapActive(row));
    }

    /**
     * Loads active pending incoming shift swaps addressed to `userId`, ordered by the recipient's
     * shift start time. Excludes offered shifts and teams with shift swaps disabled.
     */
    async getPendingIncomingSwaps(userId: number): Promise<IncomingShiftSwap[]> {
        const rows = await this.#selectPendingRows('incoming', userId);

        const swaps: IncomingShiftSwap[] = [];
        for (const row of rows) {
            const active = this.#resolveActiveSwap(row);
            const team = this.#eventState.volunteers.getTeam(row.teamId);
            const requester = this.#eventState.volunteers.getVolunteer(row.requesterUserId);
            if (!active || !team?.enableShiftSwaps || !requester)
                continue;

            const formatShiftTime = (startMs: number, endMs: number) => formatTimeRange(
                toEventTime(startMs, this.#eventState.timeZone),
                toEventTime(endMs, this.#eventState.timeZone),
                { includeDay: true });

            swaps.push({
                requesterAvatar: requester.avatar,
                requesterFirstName: requester.firstName,
                requesterName: requester.name,
                requesterShiftName: active.reqShift.name,
                requesterShiftTime: formatShiftTime(active.req.startMs, active.req.endMs),
                swapId: row.swapId,
                swapToken: row.swapToken,
                targetShiftName: active.tgtShift.name,
                targetShiftTime: formatShiftTime(active.tgt.startMs, active.tgt.endMs),
                targetStartMs: active.tgt.startMs,
                teamColourDark: team.colourDark,
                teamColourLight: team.colourLight,
                teamId: team.id,
                teamName: team.name,
            });
        }

        return swaps.sort((a, b) => a.targetStartMs - b.targetStartMs);
    }
}
