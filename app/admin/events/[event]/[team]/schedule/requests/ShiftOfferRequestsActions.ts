// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tSchedule, tScheduleLogs, tUsersEvents } from '@lib/database';

import { kScheduleMutation } from '@lib/database';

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

        const updated = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .innerJoin(tUsersEvents)
                    .on(tUsersEvents.userId.equals(tSchedule.userId))
                        .and(tUsersEvents.eventId.equals(tSchedule.eventId))
                        .and(tUsersEvents.teamId.equals(team.id))
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleAvailable.equals(/* false= */ 0))
                    .and(tSchedule.scheduleOfferRequested.isNotNull())
                .select({
                    shiftId: tSchedule.shiftId,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row)
                return false;

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleAvailable: data.approved ? 1 : 0,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId))
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleAvailable.equals(/* false= */ 0))
                    .and(tSchedule.scheduleOfferRequested.isNotNull())
                .executeUpdate();

            if (!affectedRows)
                return false;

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

            return true;
        });

        if (!updated)
            return { success: false, error: 'This shift offer request is no longer open.' };

        invalidateCache('event.schedule', { eventId: event.id });

        return { success: true, refresh: true };
    });
}
