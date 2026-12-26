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
import { getSchedulePath } from '../lib/navigationTypes';
import { insertScheduleLogs, selectPendingOutgoingSwaps, selectScheduleShiftRow }
    from './shiftMutationDb';
import { invalidateCache } from '@lib/cache';
import { readSetting, readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { kScheduleMutation, tSchedule } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerShift` and `cancelShiftOffer`.
 */
const kShiftOfferData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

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
            const row = await selectScheduleShiftRow(tx, event.id, data.scheduleId);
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

            await insertScheduleLogs(tx, [ {
                actorUserId: user.id,
                eventId: event.id,
                mutation: data.approved
                    ? kScheduleMutation.Opened
                    : kScheduleMutation.OfferDismissed,
                mutationAfterUserId: row.userId,
                mutationBeforeShiftId: row.shiftId,
                mutationBeforeUserId: row.userId,
                scheduleId: data.scheduleId,
            } ]);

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
            const row = await selectScheduleShiftRow(tx, event.id, data.scheduleId);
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

            const { hasActive } = await selectPendingOutgoingSwaps(
                tx, event.id, user.id, data.scheduleId, currentTime.epochMilliseconds);
            if (hasActive)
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

            await insertScheduleLogs(tx, [ {
                actorUserId: user.id,
                eventId: event.id,
                mutation: kScheduleMutation.Offered,
                mutationAfterUserId: user.id,
                mutationBeforeShiftId: row.shiftId,
                mutationBeforeUserId: user.id,
                scheduleId: data.scheduleId,
            } ]);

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
            const row = await selectScheduleShiftRow(tx, event.id, data.scheduleId);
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

            await insertScheduleLogs(tx, [ {
                actorUserId: user.id,
                eventId: event.id,
                mutation: kScheduleMutation.OfferCancelled,
                mutationAfterUserId: user.id,
                mutationBeforeShiftId: row.shiftId,
                mutationBeforeUserId: user.id,
                scheduleId: data.scheduleId,
            } ]);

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
