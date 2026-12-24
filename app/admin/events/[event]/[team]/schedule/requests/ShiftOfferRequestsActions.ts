// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { kScheduleMutation, tSchedule, tScheduleLogs, tShifts, tUsersEvents }
    from '@lib/database';

/**
 * Zod schema describing the payload accepted by `decideShiftOfferRequest`.
 */
const kDecideShiftOfferRequestData = z.object({
    scheduleId: z.number().int().positive(),
    approved: z.boolean(),
});

/**
 * Server Action that allows team leads to approve or reject an open shift offer request.
 * Approving marks the shift as available for other volunteers to claim; rejecting clears the
 * offer request while keeping the shift assigned to the volunteer.
 */
export async function decideShiftOfferRequest(
    eventSlug: string, teamSlug: string, formData: unknown)
{
    return executeServerAction(formData, kDecideShiftOfferRequestData, async (data, props) => {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        if (!team.flags.enableScheduling)
            notFound();

        const result = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .innerJoin(tShifts)
                    .on(tShifts.shiftId.equals(tSchedule.shiftId)
                        .and(tShifts.shiftDeleted.isNull()))
                .innerJoin(tUsersEvents)
                    .on(tUsersEvents.userId.equals(tSchedule.userId)
                        .and(tUsersEvents.eventId.equals(tSchedule.eventId))
                        .and(tUsersEvents.teamId.equals(team.id)))
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleAvailable.equals(false))
                    .and(tSchedule.scheduleOfferRequested.isNotNull()))
                .select({
                    shiftId: tSchedule.shiftId,
                    shiftName: tShifts.shiftName,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row)
                return undefined;

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: !!data.approved,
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
                return undefined;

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

            return { shiftName: row.shiftName, userId: row.userId };
        });

        if (!result)
            return { success: false, error: 'This shift offer request is no longer open.' };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for(data.approved ? 'ScheduleApproveShiftOffer' : 'ScheduleDeclineShiftOffer')
            .withInitiatorUser(props.user)
            .withAffectedUser(result.userId)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: team.name,
            });

        if (result.userId !== undefined) {
            const targetUserId = result.userId;
            after(() => new VolunteerNotifier().notifyShiftOfferDecision({
                approved: data.approved,
                eventShortName: event.shortName,
                eventSlug: event.slug,
                shiftName: result.shiftName,
                targetUserId,
                teamId: team.id,
            }));
        }

        return { success: true, refresh: true };
    });
}
