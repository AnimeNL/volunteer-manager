// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { CachedEvent } from '@lib/cache';
import type { EventState } from '@lib/event';
import { formatTimeRange, toEventTime } from '../lib/programTime';
import { getSchedulePath } from '../lib/navigationTypes';
import { getTeam } from '@lib/cache';
import db, { kScheduleSwapStatus, tScheduleSwaps } from '@lib/database';

/**
 * Pending outgoing shift-swap invite initiated by the signed-in volunteer.
 */
export interface PendingShiftSwap {
    /**
     * Unique database identifier for the swap invite row.
     */
    swapId: number;

    /**
     * Shareable URL pointing the intended recipient to the swap confirmation page.
     */
    swapUrl: string;

    /**
     * Display name of the intended recipient volunteer.
     */
    targetName: string;

    /**
     * Formatted title and time range of the teammate's shift being requested.
     */
    targetShiftLabel: string;
}

/**
 * Pending incoming shift-swap invite addressed to the signed-in volunteer.
 */
export interface IncomingShiftSwap {
    /**
     * Optional avatar hash/URL of the volunteer requesting the swap.
     */
    requesterAvatar?: string;

    /**
     * First name of the volunteer requesting the swap.
     */
    requesterFirstName: string;

    /**
     * Display name of the volunteer requesting the swap.
     */
    requesterName: string;

    /**
     * Name of the shift the requester is offering in return.
     */
    requesterShiftName: string;

    /**
     * Formatted day and time range of the shift the requester is offering in return.
     */
    requesterShiftTime: string;

    /**
     * Unique database identifier for the swap invite row.
     */
    swapId: number;

    /**
     * Shareable token identifying this swap invite.
     */
    swapToken: string;

    /**
     * Name of the recipient's shift that the requester wants to take.
     */
    targetShiftName: string;

    /**
     * Formatted day and time range of the recipient's shift that the requester wants to take.
     */
    targetShiftTime: string;

    /**
     * Start timestamp (epoch milliseconds) of the recipient's shift, used for sorting.
     */
    targetStartMs: number;

    /**
     * Team identifier for grouping and multi-team badge display.
     */
    teamId: number;

    /**
     * Dark-mode accent colour for the team.
     */
    teamColourDark: string;

    /**
     * Light-mode accent colour for the team.
     */
    teamColourLight: string;

    /**
     * Display name of the team.
     */
    teamName: string;
}

/**
 * Minimal shift-swap ownership and assignment identifiers needed to check liveness.
 */
export interface PendingShiftSwapRecord {
    /**
     * Assignment ID offered by the requester.
     */
    requesterScheduleId: number;

    /**
     * User ID of the volunteer who initiated the swap.
     */
    requesterUserId: number;

    /**
     * Assignment ID belonging to the colleague being requested.
     */
    targetScheduleId: number;

    /**
     * User ID of the colleague whose shift is being requested.
     */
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
     * Returns whether a pending swap is still live in `eventState`: both assignments and shifts
     * exist, ownership has not changed, neither shift has started yet, and neither volunteer has
     * another assignment overlapping the shift they would take.
     */
    isPendingSwapActive(swap: PendingShiftSwapRecord): boolean {
        const req = this.#eventState.shifts.getAssignment(swap.requesterScheduleId);
        const tgt = this.#eventState.shifts.getAssignment(swap.targetScheduleId);
        if (!req || !tgt)
            return false;

        if (req.userId !== swap.requesterUserId || tgt.userId !== swap.targetUserId)
            return false;

        if (req.startMs <= this.#nowMs || tgt.startMs <= this.#nowMs)
            return false;

        if (req.available || req.offerRequestedMs !== undefined ||
            tgt.available || tgt.offerRequestedMs !== undefined)
        {
            return false;
        }

        if (!this.#eventState.shifts.getShift(req.shiftId) ||
            !this.#eventState.shifts.getShift(tgt.shiftId))
        {
            return false;
        }

        return !ShiftSwapStore.hasOverlappingAssignment(
            this.#eventState, swap.requesterUserId, tgt.startMs, tgt.endMs, req.id) &&
            !ShiftSwapStore.hasOverlappingAssignment(
                this.#eventState, swap.targetUserId, req.startMs, req.endMs, tgt.id);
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
    async #selectActivePendingRows(
        role: 'incoming' | 'outgoing', userId: number): Promise<ActivePendingOutgoingRow[]>
    {
        const userColumn = role === 'outgoing'
            ? tScheduleSwaps.requesterUserId
            : tScheduleSwaps.targetUserId;

        const rows = await db.selectFrom(tScheduleSwaps)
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

        return rows.filter(row => this.isPendingSwapActive(row));
    }

    /**
     * Loads active pending outgoing shift swaps for `userId`, keyed by `requesterScheduleId`,
     * including shareable invite URLs and formatted target shift labels.
     */
    async getPendingOutgoingSwaps(userId: number): Promise<Map<number, PendingShiftSwap>> {
        const rows = await this.#selectActivePendingRows('outgoing', userId);
        const map = new Map<number, PendingShiftSwap>();
        const teamDomains = new Map<number, string | undefined>();

        for (const row of rows) {
            const tgt = this.#eventState.shifts.getAssignment(row.targetScheduleId);
            if (!tgt)
                continue;

            if (!teamDomains.has(row.teamId))
                teamDomains.set(row.teamId, (await getTeam(row.teamId))?.domain);

            const domain = teamDomains.get(row.teamId);
            const path = getSchedulePath(this.#event.slug, `/schedule/swap/${row.swapToken}`);
            const time = formatTimeRange(
                toEventTime(tgt.startMs, this.#eventState.timeZone),
                toEventTime(tgt.endMs, this.#eventState.timeZone),
                { includeDay: true });

            map.set(row.requesterScheduleId, {
                swapId: row.swapId,
                swapUrl: domain ? `https://${domain}${path}` : path,
                targetName:
                    this.#eventState.volunteers.getVolunteer(row.targetUserId)?.name ??
                        'your teammate',
                targetShiftLabel:
                    `${this.#eventState.shifts.getShift(tgt.shiftId)?.name ?? 'Shift'} (${time})`,
            });
        }

        return map;
    }

    /**
     * Returns whether `userId` has an active pending outgoing shift swap for `scheduleId`.
     */
    async hasPendingOutgoingSwap(userId: number, scheduleId: number): Promise<boolean> {
        const rows = await this.#selectActivePendingRows('outgoing', userId);
        return rows.some(row => row.requesterScheduleId === scheduleId);
    }

    /**
     * Loads active pending incoming shift swaps addressed to `userId`, ordered by the recipient's
     * shift start time. Excludes offered shifts and teams with shift swaps disabled.
     */
    async getPendingIncomingSwaps(userId: number): Promise<IncomingShiftSwap[]> {
        const rows = await this.#selectActivePendingRows('incoming', userId);

        const swaps: IncomingShiftSwap[] = [];
        for (const row of rows) {
            const team = this.#eventState.volunteers.getTeam(row.teamId);
            const requester = this.#eventState.volunteers.getVolunteer(row.requesterUserId);
            const req = this.#eventState.shifts.getAssignment(row.requesterScheduleId);
            const tgt = this.#eventState.shifts.getAssignment(row.targetScheduleId);
            if (!team?.enableShiftSwaps || !requester || !req || !tgt)
                continue;

            const reqShift = this.#eventState.shifts.getShift(req.shiftId);
            const tgtShift = this.#eventState.shifts.getShift(tgt.shiftId);
            if (!reqShift || !tgtShift)
                continue;

            const formatShiftTime = (startMs: number, endMs: number) => formatTimeRange(
                toEventTime(startMs, this.#eventState.timeZone),
                toEventTime(endMs, this.#eventState.timeZone),
                { includeDay: true });

            swaps.push({
                requesterAvatar: requester.avatar,
                requesterFirstName: requester.firstName,
                requesterName: requester.name,
                requesterShiftName: reqShift.name,
                requesterShiftTime: formatShiftTime(req.startMs, req.endMs),
                swapId: row.swapId,
                swapToken: row.swapToken,
                targetShiftName: tgtShift.name,
                targetShiftTime: formatShiftTime(tgt.startMs, tgt.endMs),
                targetStartMs: tgt.startMs,
                teamColourDark: team.colourDark,
                teamColourLight: team.colourLight,
                teamId: team.id,
                teamName: team.name,
            });
        }

        return swaps.sort((a, b) => a.targetStartMs - b.targetStartMs);
    }
}
