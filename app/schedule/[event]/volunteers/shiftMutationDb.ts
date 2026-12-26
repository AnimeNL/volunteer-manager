// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type db from '@lib/database';
import { getSchedulePath } from '../lib/navigationTypes';
import { getTeam } from '@lib/cache';
import { kScheduleMutation, kScheduleSwapStatus, tSchedule, tScheduleLogs, tScheduleSwaps,
    tShifts, tShiftsCategories, tTeams } from '@lib/database';

/**
 * Type alias for a `ts-sql-query` MariaDB transaction handle.
 */
export type ScheduleDbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ScheduleDbHandle = ScheduleDbTransaction | typeof db;
type ScheduleMutation = (typeof kScheduleMutation)[keyof typeof kScheduleMutation];

interface ScheduleLogEntry {
    actorUserId: number;
    eventId: number;
    mutation: ScheduleMutation;
    mutationAfterShiftId?: number;
    mutationAfterUserId?: number;
    mutationBeforeShiftId?: number;
    mutationBeforeUserId?: number;
    scheduleId: number;
}

/**
 * Checks whether `userId` already has any active shift overlapping `[start, end)` inside `tx`,
 * optionally excluding a specific `scheduleId` (e.g. the shift being swapped out).
 */
export async function hasDatabaseOverlap(
    tx: ScheduleDbTransaction,
    eventId: number,
    userId: number,
    start: Temporal.ZonedDateTime,
    end: Temporal.ZonedDateTime,
    excludeScheduleId?: number,
): Promise<boolean> {
    const baseCondition = tSchedule.eventId.equals(eventId)
        .and(tSchedule.userId.equals(userId))
        .and(tSchedule.scheduleDeleted.isNull())
        .and(tSchedule.scheduleTimeStart.lessThan(end))
        .and(tSchedule.scheduleTimeEnd.greaterThan(start));
    const where = excludeScheduleId !== undefined
        ? baseCondition.and(tSchedule.scheduleId.notEquals(excludeScheduleId))
        : baseCondition;

    const id = await tx.selectFrom(tSchedule)
        .where(where)
        .selectOneColumn(tSchedule.scheduleId)
        .limit(1)
        .executeSelectNoneOrOne();

    return id !== null && id !== undefined;
}

/**
 * Loads an active schedule assignment joined with its shift, category, and team flags.
 */
export async function selectScheduleShiftRow(
    tx: ScheduleDbTransaction,
    eventId: number,
    scheduleId: number,
) {
    return tx.selectFrom(tSchedule)
        .innerJoin(tShifts)
            .on(tShifts.shiftId.equals(tSchedule.shiftId)
                .and(tShifts.shiftDeleted.isNull()))
        .innerJoin(tShiftsCategories)
            .on(tShiftsCategories.shiftCategoryId.equals(tShifts.shiftCategoryId))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tShifts.teamId))
        .where(tSchedule.scheduleId.equals(scheduleId)
            .and(tSchedule.eventId.equals(eventId))
            .and(tSchedule.scheduleDeleted.isNull()))
        .select({
            available: tSchedule.scheduleAvailable,
            categoryTone: tShiftsCategories.shiftCategoryTone,
            countsContribution: tShiftsCategories.shiftCategoryCountContribution,
            enableShiftSwaps: tTeams.teamFlagEnableShiftSwaps,
            end: tSchedule.scheduleTimeEnd,
            offerRequested: tSchedule.scheduleOfferRequested,
            requireApproval: tTeams.teamFlagShiftOfferApproval,
            shiftId: tShifts.shiftId,
            shiftName: tShifts.shiftName,
            start: tSchedule.scheduleTimeStart,
            teamId: tTeams.teamId,
            teamName: tTeams.teamName,
            teamSlug: tTeams.teamSlug,
            teamTitle: tTeams.teamTitle,
            userId: tSchedule.userId,
        })
        .executeSelectNoneOrOne();
}

/**
 * Loads pending outgoing swap rows for `scheduleId`, classifying whether an active swap blocks
 * further actions and returning any stale swap IDs whose target changed or already started.
 */
export async function selectPendingOutgoingSwaps(
    tx: ScheduleDbTransaction,
    eventId: number,
    requesterUserId: number,
    scheduleId: number,
    nowMs: number,
): Promise<{ hasActive: boolean; staleSwapIds: number[] }> {
    const tTargetSchedule = tSchedule.forUseInLeftJoinAs('target_schedule');
    const rows = await tx.selectFrom(tScheduleSwaps)
        .leftJoin(tTargetSchedule)
            .on(tTargetSchedule.scheduleId.equals(tScheduleSwaps.targetScheduleId)
                .and(tTargetSchedule.eventId.equals(eventId))
                .and(tTargetSchedule.scheduleDeleted.isNull()))
        .where(tScheduleSwaps.eventId.equals(eventId)
            .and(tScheduleSwaps.requesterScheduleId.equals(scheduleId))
            .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
        .select({
            liveTargetUserId: tTargetSchedule.userId,
            requesterUserId: tScheduleSwaps.requesterUserId,
            swapId: tScheduleSwaps.swapId,
            targetStart: tTargetSchedule.scheduleTimeStart,
            targetUserId: tScheduleSwaps.targetUserId,
        })
        .executeSelectMany();

    const staleSwapIds: number[] = [];
    for (const row of rows) {
        const isActive =
            row.requesterUserId === requesterUserId &&
            row.liveTargetUserId === row.targetUserId &&
            row.targetStart !== undefined &&
            row.targetStart !== null &&
            row.targetStart.epochMilliseconds > nowMs;

        if (isActive)
            return { hasActive: true, staleSwapIds };

        staleSwapIds.push(row.swapId);
    }

    return { hasActive: false, staleSwapIds };
}

/**
 * Returns the subset of `scheduleIds` that were originally created by `userId` for themselves.
 */
export async function selectSelfCreatedScheduleIds(
    tx: ScheduleDbHandle,
    eventId: number,
    userId: number,
    scheduleIds: readonly number[],
): Promise<Set<number>> {
    if (!scheduleIds.length)
        return new Set();

    const ids = await tx.selectFrom(tScheduleLogs)
        .where(tScheduleLogs.eventId.equals(eventId)
            .and(tScheduleLogs.scheduleId.in(scheduleIds))
            .and(tScheduleLogs.mutation.equals(kScheduleMutation.Created))
            .and(tScheduleLogs.mutationUserId.equals(userId))
            .and(tScheduleLogs.mutationAfterUserId.equals(userId)))
        .selectOneColumn(tScheduleLogs.scheduleId)
        .executeSelectMany();

    return new Set(ids);
}

/**
 * Inserts one or more schedule mutation audit rows into `tScheduleLogs` inside `tx`.
 */
export async function insertScheduleLogs(
    tx: ScheduleDbTransaction,
    entries: readonly ScheduleLogEntry[],
): Promise<void> {
    await tx.insertInto(tScheduleLogs)
        .values(entries.map(entry => ({
            eventId: entry.eventId,
            scheduleId: entry.scheduleId,
            mutation: entry.mutation,
            mutationBeforeShiftId: entry.mutationBeforeShiftId,
            mutationBeforeUserId: entry.mutationBeforeUserId,
            mutationAfterShiftId: entry.mutationAfterShiftId,
            mutationAfterUserId: entry.mutationAfterUserId,
            mutationUserId: entry.actorUserId,
        })))
        .executeInsert();
}

/**
 * Resolves a team-domain-qualified schedule URL when the team configures a custom domain, falling
 * back to the relative portal path otherwise.
 */
export async function resolveTeamScheduleUrl(
    teamId: number,
    eventSlug: string,
    subpath = '/schedule',
): Promise<string> {
    const domain = (await getTeam(teamId))?.domain;
    const path = getSchedulePath(eventSlug, subpath);
    return domain ? `https://${domain}${path}` : path;
}
