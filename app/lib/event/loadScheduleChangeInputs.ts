// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { CurrentScheduleSnapshot, ScheduleLogEntry } from './ScheduleChangeDiffer';
import db, { tSchedule, tScheduleLogs, tShifts } from '@lib/database';

/**
 * Loads `tScheduleLogs` entries for `eventId` strictly after `since`, along with the current
 * `tSchedule` snapshot for every `scheduleId` touched by those logs.
 */
export async function loadScheduleChangeInputs(
    eventId: number,
    since: Temporal.ZonedDateTime,
): Promise<{
    logs: ScheduleLogEntry[];
    currentByScheduleId: Map<number, CurrentScheduleSnapshot>;
}> {
    const beforeShiftsJoin = tShifts.forUseInLeftJoinAs('bsj');
    const afterShiftsJoin = tShifts.forUseInLeftJoinAs('asj');

    const logRows = await db.selectFrom(tScheduleLogs)
        .leftJoin(beforeShiftsJoin)
            .on(beforeShiftsJoin.shiftId.equals(tScheduleLogs.mutationBeforeShiftId))
        .leftJoin(afterShiftsJoin)
            .on(afterShiftsJoin.shiftId.equals(tScheduleLogs.mutationAfterShiftId))
        .where(tScheduleLogs.eventId.equals(eventId)
            .and(tScheduleLogs.mutationDate.greaterThan(since)))
        .select({
            mutationId: tScheduleLogs.mutationId,
            scheduleId: tScheduleLogs.scheduleId,
            mutation: tScheduleLogs.mutation,
            mutationDate: tScheduleLogs.mutationDate,
            mutationUserId: tScheduleLogs.mutationUserId,
            beforeShiftId: tScheduleLogs.mutationBeforeShiftId,
            beforeShiftName: beforeShiftsJoin.shiftName,
            beforeTimeStart: tScheduleLogs.mutationBeforeTimeStart,
            beforeTimeEnd: tScheduleLogs.mutationBeforeTimeEnd,
            beforeUserId: tScheduleLogs.mutationBeforeUserId,
            afterShiftId: tScheduleLogs.mutationAfterShiftId,
            afterShiftName: afterShiftsJoin.shiftName,
            afterTimeStart: tScheduleLogs.mutationAfterTimeStart,
            afterTimeEnd: tScheduleLogs.mutationAfterTimeEnd,
            afterUserId: tScheduleLogs.mutationAfterUserId,
        })
        .executeSelectMany();

    if (!logRows.length)
        return { logs: [], currentByScheduleId: new Map() };

    const scheduleIds = [ ...new Set(logRows.map(row => row.scheduleId)) ];
    const shiftsJoin = tShifts.forUseInLeftJoin();

    const currentRows = await db.selectFrom(tSchedule)
        .leftJoin(shiftsJoin)
            .on(shiftsJoin.shiftId.equals(tSchedule.shiftId))
        .where(tSchedule.eventId.equals(eventId)
            .and(tSchedule.scheduleId.in(scheduleIds)))
        .select({
            scheduleId: tSchedule.scheduleId,
            userId: tSchedule.userId,
            shiftId: tSchedule.shiftId,
            shiftName: shiftsJoin.shiftName,
            start: tSchedule.scheduleTimeStart,
            end: tSchedule.scheduleTimeEnd,
            deleted: tSchedule.scheduleDeleted,
        })
        .executeSelectMany();

    const currentByScheduleId = new Map<number, CurrentScheduleSnapshot>();
    for (const row of currentRows) {
        currentByScheduleId.set(row.scheduleId, {
            scheduleId: row.scheduleId,
            userId: row.userId,
            shiftId: row.shiftId,
            shiftName: row.shiftName,
            start: row.start,
            end: row.end,
            deleted: row.deleted !== undefined,
        });
    }

    return { logs: logRows, currentByScheduleId };
}
