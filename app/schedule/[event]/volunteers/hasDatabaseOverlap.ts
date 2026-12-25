// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import db, { tSchedule } from '@lib/database';

/**
 * Type alias for a `ts-sql-query` MariaDB transaction handle.
 */
export type ScheduleDbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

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
