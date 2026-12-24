// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { Publish, kSubscriptionType } from '@lib/subscriptions';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { executeServerAction } from '@lib/serverAction';
import { formatTimeRange, toEventTime } from '../lib/programTime';
import { invalidateCache } from '@lib/cache';
import { readSetting, readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { kScheduleMutation, tSchedule, tScheduleLogs, tShifts, tTeams } from '@lib/database';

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

const kOfferErrors: Record<Exclude<OfferTransactionResult['status'], 'ok'>, string> = {
    'past-or-active': 'This shift has already started or finished.',
    'already-offered': 'An offer has already been requested for this shift.',
    unavailable: 'This shift is no longer assigned to you.',
};

const kCancelOfferErrors: Record<Exclude<CancelTransactionResult['status'], 'ok'>, string> = {
    'past-or-active': 'This shift has already started or finished.',
    'not-offered': 'This shift does not have an active offer request.',
    unavailable: 'This shift is no longer assigned to you. Someone may have claimed it.',
};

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
 * Zod schema describing the payload accepted by `decideShiftOffer`.
 */
const kDecideShiftOfferData = z.object({
    approved: z.boolean(),
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

type DecideTransactionResult =
    | {
        status: 'ok';
        shiftName: string;
        teamId: number;
        teamName: string;
        userId?: number;
    }
    | { status: 'forbidden' | 'past-or-active' | 'unavailable' };

/**
 * Server Action allowing team leads with `volunteers.schedules:update` to approve or decline a
 * pending shift offer directly from the schedule portal, notifying the original volunteer.
 */
export async function decideShiftOffer(formData: unknown) {
    return executeServerAction(formData, kDecideShiftOfferData, async (data, props) => {
        const [ { access, currentTime, event, eventState, user }, offersEnabled ] =
            await Promise.all([
                requireScheduleAccess(props.authenticationContext, data.event, {
                    permission: { permission: 'volunteers.schedules', operation: 'update' },
                }),
                readSetting('schedule-enable-shift-offers'),
            ]);

        if (!eventState || !offersEnabled)
            return { success: false, error: 'Shift offers are not enabled for this event.' };

        const result: DecideTransactionResult = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row)
                return { status: 'unavailable' };

            if (!access.can('volunteers.schedules', 'update', {
                event: event.slug,
                team: row.teamSlug,
            })) {
                return { status: 'forbidden' };
            }

            if (row.available || row.offerRequested === undefined)
                return { status: 'unavailable' };

            if (data.approved && row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'past-or-active' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: data.approved,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleAvailable.equals(false))
                    .and(tSchedule.scheduleOfferRequested.isNotNull()))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId: data.scheduleId,
                    mutation: data.approved
                        ? kScheduleMutation.Opened
                        : kScheduleMutation.OfferDismissed,
                    mutationBeforeShiftId: row.shiftId,
                    mutationBeforeUserId: row.userId,
                    mutationAfterUserId: row.userId,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return {
                status: 'ok',
                shiftName: row.shiftName,
                teamId: row.teamId,
                teamName: row.teamName,
                userId: row.userId,
            };
        });

        if (result.status === 'forbidden')
            forbidden();

        if (result.status === 'past-or-active') {
            return {
                success: false,
                error: 'This shift has already started and can no longer be opened for cover.',
            };
        }

        if (result.status !== 'ok')
            return { success: false, error: 'This shift offer request is no longer pending.' };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for(data.approved ? 'ScheduleApproveShiftOffer' : 'ScheduleDeclineShiftOffer')
            .withInitiatorUser(props.user)
            .withAffectedUser(result.userId)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        if (result.userId !== undefined) {
            const targetUserId = result.userId;
            after(() => new VolunteerNotifier().notifyShiftOfferDecision({
                approved: data.approved,
                eventShortName: event.shortName,
                eventSlug: event.slug,
                shiftName: result.shiftName,
                targetUserId,
                teamId: result.teamId,
            }));
        }

        return { refresh: true, success: true };
    });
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

        if (result.status !== 'ok')
            return { success: false, error: kOfferErrors[result.status] };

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

        if (result.status !== 'ok')
            return { success: false, error: kCancelOfferErrors[result.status] };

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
