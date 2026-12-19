// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { Publish, kSubscriptionType } from '@lib/subscriptions';
import { executeServerAction } from '@lib/serverAction';
import { formatTimeRange, toEventTime } from '../lib/programTime';
import { invalidateCache } from '@lib/cache';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { tSchedule, tScheduleLogs, tShifts, tTeams } from '@lib/database';

import { kScheduleMutation } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerShift` and `cancelShiftOffer`.
 */
const kShiftOfferData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

type OfferTransactionResult =
    | {
        status: 'ok';
        endMs: number;
        needsLeadApproval: boolean;
        shiftName: string;
        startMs: number;
        teamId: number;
        teamName: string;
        teamSlug: string;
        teamTitle: string;
    }
    | { status: 'already-offered' }
    | { status: 'past-or-active' }
    | { status: 'unavailable' };

type CancelTransactionResult =
    | { status: 'ok'; shiftName: string; teamName: string }
    | { status: 'not-offered' }
    | { status: 'past-or-active' }
    | { status: 'unavailable' };

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function selectShiftOfferRow(
    tx: DatabaseTransaction,
    eventId: number,
    scheduleId: number,
) {
    return tx.selectFrom(tSchedule)
        .innerJoin(tShifts)
            .on(tShifts.shiftId.equals(tSchedule.shiftId)
                .and(tShifts.shiftDeleted.isNull()))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tShifts.teamId))
        .where(tSchedule.scheduleId.equals(scheduleId)
            .and(tSchedule.eventId.equals(eventId))
            .and(tSchedule.scheduleDeleted.isNull()))
        .select({
            available: tSchedule.scheduleAvailable,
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

async function insertShiftOfferLog(
    tx: DatabaseTransaction,
    params: {
        eventId: number;
        mutation: typeof kScheduleMutation.Offered | typeof kScheduleMutation.OfferCancelled;
        scheduleId: number;
        shiftId: number;
        userId: number;
    },
) {
    await tx.insertInto(tScheduleLogs)
        .set({
            eventId: params.eventId,
            scheduleId: params.scheduleId,
            mutation: params.mutation,
            mutationBeforeShiftId: params.shiftId,
            mutationBeforeUserId: params.userId,
            mutationAfterUserId: params.userId,
            mutationUserId: params.userId,
        })
        .executeInsert();
}

/**
 * Server Action allowing the signed-in volunteer to offer an assigned future shift for lead
 * approval and reassignment.
 */
export async function offerShift(formData: unknown) {
    return executeServerAction(formData, kShiftOfferData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, settings ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readSettings([
                'schedule-enable-shift-offers',
                'schedule-shift-offer-approval-cutoff-minutes',
            ]),
        ]);

        if (!eventState || !settings['schedule-enable-shift-offers'])
            return { success: false, error: 'Shift offers are not enabled for this event.' };

        const cutoffMinutes = settings['schedule-shift-offer-approval-cutoff-minutes'] ?? 30;
        const cutoffMs = cutoffMinutes > 0 ? cutoffMinutes * 60 * 1000 : 0;

        const result: OfferTransactionResult = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row || row.userId !== user.id)
                return { status: 'unavailable' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'past-or-active' };

            if (row.available || row.offerRequested !== undefined)
                return { status: 'already-offered' };

            const msUntilShift = row.start.epochMilliseconds - currentTime.epochMilliseconds;
            const needsLeadApproval = row.requireApproval || (cutoffMs > 0 && msUntilShift <= cutoffMs);

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: !needsLeadApproval,
                    scheduleOfferRequested: needsLeadApproval ? tx.currentZonedDateTime() : null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleAvailable.equals(false))
                    .and(tSchedule.scheduleOfferRequested.isNull())
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime)))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await insertShiftOfferLog(tx, {
                eventId: event.id,
                mutation: kScheduleMutation.Offered,
                scheduleId: data.scheduleId,
                shiftId: row.shiftId,
                userId: user.id,
            });

            return {
                status: 'ok',
                endMs: row.end.epochMilliseconds,
                needsLeadApproval,
                shiftName: row.shiftName,
                startMs: row.start.epochMilliseconds,
                teamId: row.teamId,
                teamName: row.teamName,
                teamSlug: row.teamSlug,
                teamTitle: row.teamTitle,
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

        if (result.needsLeadApproval) {
            const formattedTime = formatTimeRange(
                toEventTime(result.startMs, event.timeZone),
                toEventTime(result.endMs, event.timeZone),
                { includeDay: true });

            after(() => Publish({
                type: kSubscriptionType.ShiftOffer,
                typeId: result.teamId,
                sourceUserId: user.id,
                message: {
                    event: event.shortName,
                    eventSlug: event.slug,
                    name: props.user.name,
                    shift: result.shiftName,
                    teamSlug: result.teamSlug,
                    teamTitle: result.teamTitle,
                    time: formattedTime,
                    userId: user.id,
                },
            }));
        }

        return { close: true, refresh: true, success: true };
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

        if (!eventState)
            return { success: false, error: 'Schedule data is unavailable for this event.' };

        const result: CancelTransactionResult = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row || row.userId !== user.id)
                return { status: 'unavailable' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'past-or-active' };

            if (!row.available && row.offerRequested === undefined)
                return { status: 'not-offered' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: false,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime))
                    .and(tSchedule.scheduleOfferRequested.isNotNull()
                        .or(tSchedule.scheduleAvailable.equals(true))))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await insertShiftOfferLog(tx, {
                eventId: event.id,
                mutation: kScheduleMutation.OfferCancelled,
                scheduleId: data.scheduleId,
                shiftId: row.shiftId,
                userId: user.id,
            });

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
                error: 'This shift is no longer assigned to you. Someone may have claimed it.',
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
