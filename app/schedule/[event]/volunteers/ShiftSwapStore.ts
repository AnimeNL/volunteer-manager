// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { CachedEvent } from '@lib/cache';
import type { EventState } from '@lib/event';
import { formatTimeRange, toEventTime } from '../lib/programTime';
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
     * Returns whether a pending swap is still live in `eventState`: both assignments and shifts
     * exist, ownership has not changed, and neither shift has started yet.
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

        return !!this.#eventState.shifts.getShift(req.shiftId) &&
            !!this.#eventState.shifts.getShift(tgt.shiftId);
    }

    /**
     * Queries pending outgoing swap rows for `userId` and filters out any whose shifts have
     * started, been removed, or changed ownership.
     */
    async #selectActivePendingOutgoingRows(userId: number): Promise<ActivePendingOutgoingRow[]> {
        const rows = await db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.eventId.equals(this.#event.id)
                .and(tScheduleSwaps.requesterUserId.equals(userId))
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
        const rows = await this.#selectActivePendingOutgoingRows(userId);
        const map = new Map<number, PendingShiftSwap>();
        const teamDomains = new Map<number, string | undefined>();

        for (const row of rows) {
            const tgt = this.#eventState.shifts.getAssignment(row.targetScheduleId);
            if (!tgt)
                continue;

            if (!teamDomains.has(row.teamId))
                teamDomains.set(row.teamId, (await getTeam(row.teamId))?.domain);

            const domain = teamDomains.get(row.teamId);
            const path = `/schedule/${this.#event.slug}/swap/${row.swapToken}`;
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
     * Loads active pending outgoing shift swaps for `userId`, keyed by `requesterScheduleId`,
     * mapping each to the target colleague's first name without resolving team domains.
     */
    async getPendingOutgoingSwapTargets(userId: number): Promise<Map<number, string>> {
        const rows = await this.#selectActivePendingOutgoingRows(userId);
        const map = new Map<number, string>();
        for (const row of rows) {
            const firstName =
                this.#eventState.volunteers.getVolunteer(row.targetUserId)?.firstName ?? '';
            map.set(row.requesterScheduleId, firstName);
        }

        return map;
    }
}
