// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { tSchedule, tScheduleLogs, tShifts, tTeams } from '@lib/database';

import { kMutation } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerShift` and `cancelShiftOffer`.
 */
const kShiftOfferData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

type OfferTransactionResult =
    | { status: 'ok'; shiftName: string; teamName: string }
    | { status: 'already-offered' }
    | { status: 'past-or-active' }
    | { status: 'unavailable' };

type CancelTransactionResult =
    | { status: 'ok'; shiftName: string; teamName: string }
    | { status: 'not-offered' }
    | { status: 'past-or-active' }
    | { status: 'unavailable' };

/**
 * Server Action allowing the signed-in volunteer to offer an assigned future shift for lead
 * approval and reassignment.
 */
export async function offerShift(formData: unknown) {
    return executeServerAction(formData, kShiftOfferData, async (data, props) => {
        const { currentTime, event, eventState, user } = await requireScheduleAccess(
            props.authenticationContext, data.event);

        if (!eventState || !await readSetting('schedule-enable-shift-offers'))
            return { success: false, error: 'Shift offers are not enabled for this event.' };

        const result: OfferTransactionResult = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .innerJoin(tShifts)
                    .on(tShifts.shiftId.equals(tSchedule.shiftId))
                        .and(tShifts.shiftDeleted.isNull())
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tShifts.teamId))
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                .select({
                    available: tSchedule.scheduleAvailable,
                    offerRequested: tSchedule.scheduleOfferRequested,
                    shiftId: tShifts.shiftId,
                    shiftName: tShifts.shiftName,
                    start: tSchedule.scheduleTimeStart,
                    teamName: tTeams.teamName,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row || row.userId !== user.id)
                return { status: 'unavailable' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'past-or-active' };

            if (row.available || row.offerRequested !== undefined)
                return { status: 'already-offered' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleOfferRequested: tx.currentZonedDateTime(),
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleAvailable.equals(/* false= */ 0))
                    .and(tSchedule.scheduleOfferRequested.isNull())
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId: data.scheduleId,
                    mutation: kMutation.Updated,
                    mutationBeforeShiftId: row.shiftId,
                    mutationBeforeUserId: user.id,
                    mutationAfterUserId: user.id,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return {
                status: 'ok',
                shiftName: row.shiftName,
                teamName: row.teamName,
            };
        });

        if (result.status === 'past-or-active') {
            return {
                success: false,
                error: 'This shift has already started or finished.',
            };
        }

        if (result.status === 'already-offered') {
            return {
                success: false,
                error: 'An offer has already been requested for this shift.',
            };
        }

        if (result.status === 'unavailable') {
            return {
                success: false,
                error: 'This shift is no longer assigned to you.',
            };
        }

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleOfferShift')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        return { success: true, refresh: true };
    });
}

/**
 * Server Action allowing the signed-in volunteer to withdraw a pending or approved shift offer,
 * provided the shift has not yet been claimed by someone else or started.
 */
export async function cancelShiftOffer(formData: unknown) {
    return executeServerAction(formData, kShiftOfferData, async (data, props) => {
        const { currentTime, event, eventState, user } = await requireScheduleAccess(
            props.authenticationContext, data.event);

        if (!eventState || !await readSetting('schedule-enable-shift-offers'))
            return { success: false, error: 'Shift offers are not enabled for this event.' };

        const result: CancelTransactionResult = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .innerJoin(tShifts)
                    .on(tShifts.shiftId.equals(tSchedule.shiftId))
                        .and(tShifts.shiftDeleted.isNull())
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tShifts.teamId))
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                .select({
                    available: tSchedule.scheduleAvailable,
                    offerRequested: tSchedule.scheduleOfferRequested,
                    shiftId: tShifts.shiftId,
                    shiftName: tShifts.shiftName,
                    start: tSchedule.scheduleTimeStart,
                    teamName: tTeams.teamName,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row || row.userId !== user.id)
                return { status: 'unavailable' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'past-or-active' };

            if (!row.available && row.offerRequested === undefined)
                return { status: 'not-offered' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: 0,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime))
                    .and(tSchedule.scheduleOfferRequested.isNotNull()
                        .or(tSchedule.scheduleAvailable.equals(/* true= */ 1)))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId: data.scheduleId,
                    mutation: kMutation.Updated,
                    mutationBeforeShiftId: row.shiftId,
                    mutationBeforeUserId: user.id,
                    mutationAfterUserId: user.id,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return {
                status: 'ok',
                shiftName: row.shiftName,
                teamName: row.teamName,
            };
        });

        if (result.status === 'past-or-active') {
            return {
                success: false,
                error: 'This shift has already started or finished.',
            };
        }

        if (result.status === 'not-offered') {
            return {
                success: false,
                error: 'This shift does not have an active offer request.',
            };
        }

        if (result.status === 'unavailable') {
            return {
                success: false,
                error: 'This shift is no longer assigned to you — someone may have claimed it.',
            };
        }

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleCancelShiftOffer')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        return { success: true, refresh: true };
    });
}
