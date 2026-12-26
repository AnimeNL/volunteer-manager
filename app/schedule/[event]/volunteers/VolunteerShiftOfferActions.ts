// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import type { ScheduleDbTransaction } from './hasDatabaseOverlap';
import { LogBuilder } from '@lib/log';
import { Publish, kSubscriptionType } from '@lib/subscriptions';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { executeServerAction } from '@lib/serverAction';
import { formatTimeRange, toEventTime } from '../lib/programTime';
import { getSchedulePath } from '../lib/navigationTypes';
import { invalidateCache } from '@lib/cache';
import { readSetting, readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { kScheduleMutation, kScheduleSwapStatus, tSchedule, tScheduleLogs,
    tScheduleSwaps, tShifts, tShiftsCategories, tTeams } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerShift` and `cancelShiftOffer`.
 */
const kShiftOfferData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

async function selectShiftOfferRow(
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
    tx: ScheduleDbTransaction,
    params: {
        actorUserId: number;
        eventId: number;
        mutation:
            | typeof kScheduleMutation.OfferCancelled
            | typeof kScheduleMutation.OfferDismissed
            | typeof kScheduleMutation.Offered
            | typeof kScheduleMutation.Opened;
        scheduleId: number;
        shiftId: number;
        userId?: number;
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
            mutationUserId: params.actorUserId,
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

        const result = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row)
                return { error: 'This shift offer request is no longer pending.' };

            if (!access.can('volunteers.schedules', 'update', {
                event: event.slug,
                team: row.teamSlug,
            })) {
                return { forbidden: true as const };
            }

            if (row.available || row.offerRequested === undefined)
                return { error: 'This shift offer request is no longer pending.' };

            if (data.approved && row.start.epochMilliseconds <= currentTime.epochMilliseconds) {
                return {
                    error: 'This shift has already started and can no longer be opened for cover.',
                };
            }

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
                return { error: 'This shift offer request is no longer pending.' };

            await insertShiftOfferLog(tx, {
                actorUserId: user.id,
                eventId: event.id,
                mutation: data.approved
                    ? kScheduleMutation.Opened
                    : kScheduleMutation.OfferDismissed,
                scheduleId: data.scheduleId,
                shiftId: row.shiftId,
                userId: row.userId,
            });

            return {
                shiftName: row.shiftName,
                teamId: row.teamId,
                teamName: row.teamName,
                userId: row.userId,
            };
        });

        if ('forbidden' in result)
            forbidden();

        if ('error' in result)
            return { success: false, error: result.error };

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
                'schedule-shift-offer-cutoff-minutes',
            ]),
        ]);

        if (!eventState || !settings['schedule-enable-shift-offers'])
            return { success: false, error: 'Shift offers are not enabled for this event.' };

        const cutoffMinutes = settings['schedule-shift-offer-cutoff-minutes'] ?? 30;
        const cutoffMs = cutoffMinutes > 0 ? cutoffMinutes * 60 * 1000 : 0;

        const result = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row || row.userId !== user.id)
                return { error: 'This shift is no longer assigned to you.' };

            if (!row.countsContribution || row.categoryTone !== undefined)
                return { error: 'This shift cannot be offered for cover.' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { error: 'This shift has already started or finished.' };

            if (row.available || row.offerRequested !== undefined)
                return { error: 'An offer has already been requested for this shift.' };

            const msUntilShift = row.start.epochMilliseconds - currentTime.epochMilliseconds;
            if (cutoffMs > 0 && msUntilShift <= cutoffMs) {
                return {
                    error:
                        'This shift starts too soon to offer to anyone. Swap directly with a ' +
                        'teammate or contact a team lead.',
                };
            }

            const tTargetSchedule = tSchedule.forUseInLeftJoinAs('target_schedule');
            const pendingSwaps = await tx.selectFrom(tScheduleSwaps)
                .leftJoin(tTargetSchedule)
                    .on(tTargetSchedule.scheduleId.equals(tScheduleSwaps.targetScheduleId)
                        .and(tTargetSchedule.eventId.equals(event.id))
                        .and(tTargetSchedule.scheduleDeleted.isNull()))
                .where(tScheduleSwaps.eventId.equals(event.id)
                    .and(tScheduleSwaps.requesterScheduleId.equals(data.scheduleId))
                    .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                .select({
                    liveTargetUserId: tTargetSchedule.userId,
                    requesterUserId: tScheduleSwaps.requesterUserId,
                    targetStart: tTargetSchedule.scheduleTimeStart,
                    targetUserId: tScheduleSwaps.targetUserId,
                })
                .executeSelectMany();

            const hasActivePendingSwap = pendingSwaps.some(swap =>
                swap.requesterUserId === user.id &&
                swap.liveTargetUserId === swap.targetUserId &&
                swap.targetStart !== undefined &&
                swap.targetStart !== null &&
                swap.targetStart.epochMilliseconds > currentTime.epochMilliseconds);
            if (hasActivePendingSwap)
                return { error: 'Cancel your pending swap before offering this shift.' };

            const needsLeadApproval = row.requireApproval;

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
                return { error: 'This shift is no longer assigned to you.' };

            await insertShiftOfferLog(tx, {
                actorUserId: user.id,
                eventId: event.id,
                mutation: kScheduleMutation.Offered,
                scheduleId: data.scheduleId,
                shiftId: row.shiftId,
                userId: user.id,
            });

            return {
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

        if ('error' in result)
            return { success: false, error: result.error };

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

        const redirect = `${getSchedulePath(event.slug, '/schedule')}?shift=${data.scheduleId}`;
        return { close: true, redirect, refresh: true, success: true };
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

        const result = await db.transaction(async tx => {
            const row = await selectShiftOfferRow(tx, event.id, data.scheduleId);
            if (!row || row.userId !== user.id) {
                return {
                    error: 'This shift is no longer assigned to you. Someone may have claimed it.',
                };
            }

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { error: 'This shift has already started or finished.' };

            if (!row.available && row.offerRequested === undefined)
                return { error: 'This shift does not have an active offer request.' };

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

            if (!affectedRows) {
                return {
                    error: 'This shift is no longer assigned to you. Someone may have claimed it.',
                };
            }

            await insertShiftOfferLog(tx, {
                actorUserId: user.id,
                eventId: event.id,
                mutation: kScheduleMutation.OfferCancelled,
                scheduleId: data.scheduleId,
                shiftId: row.shiftId,
                userId: user.id,
            });

            return {
                shiftName: row.shiftName,
                teamName: row.teamName,
            };
        });

        if ('error' in result)
            return { success: false, error: result.error };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleCancelShiftOffer')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        return { close: true, refresh: true, success: true };
    });
}
