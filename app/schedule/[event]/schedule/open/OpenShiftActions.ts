// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { OpenShiftSelector } from './OpenShiftSelector';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { executeServerAction } from '@lib/serverAction';
import { getSchedulePath } from '../../lib/navigationTypes';
import { hasDatabaseOverlap, insertScheduleLogs, resolveTeamScheduleUrl,
    selectScheduleShiftRow } from '../../volunteers/shiftMutationDb';
import { invalidateCache } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { kScheduleMutation, tSchedule } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `claimOpenShift`.
 */
const kClaimOpenShiftData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

const kShiftUnavailableError =
    'This shift is no longer available. Someone else may have just claimed it.';

/**
 * Server Action allowing a volunteer to claim an available open shift on their team. Validates
 * eligibility, future start time, and schedule non-overlap atomically inside a transaction.
 */
export async function claimOpenShift(formData: unknown) {
    return executeServerAction(formData, kClaimOpenShiftData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, openShiftsEnabled ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readSetting('schedule-enable-open-shifts'),
        ]);

        if (!eventState || !openShiftsEnabled)
            return { success: false, error: 'Open shifts are not enabled for this event.' };

        const eligibleTeamIds = OpenShiftSelector.getEligibleTeamIds(eventState, user.id);
        if (!eligibleTeamIds.size)
            return { success: false, error: 'You are not eligible to claim shifts.' };

        const result = await db.transaction(async tx => {
            const row = await selectScheduleShiftRow(tx, event.id, data.scheduleId);

            if (!row?.available || !eligibleTeamIds.has(row.teamId) ||
                row.userId === user.id ||
                row.start.epochMilliseconds <= currentTime.epochMilliseconds)
            {
                return { error: kShiftUnavailableError };
            }

            if (await hasDatabaseOverlap(tx, event.id, user.id, row.start, row.end))
                return { error: 'This shift overlaps with another shift on your schedule.' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    userId: user.id,
                    scheduleAvailable: false,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleAvailable.equals(true))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime)))
                .executeUpdate();

            if (!affectedRows)
                return { error: kShiftUnavailableError };

            await insertScheduleLogs(tx, [ {
                actorUserId: user.id,
                eventId: event.id,
                mutation: kScheduleMutation.Updated,
                mutationAfterUserId: user.id,
                mutationBeforeShiftId: row.shiftId,
                mutationBeforeUserId: row.userId,
                scheduleId: data.scheduleId,
            } ]);

            return {
                beforeUserId: row.userId,
                shiftName: row.shiftName,
                teamId: row.teamId,
                teamName: row.teamName,
            };
        });

        if ('error' in result)
            return { success: false, error: result.error };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleClaimShift')
            .withInitiatorUser(props.user)
            .withAffectedUser(result.beforeUserId)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        if (result.beforeUserId !== undefined) {
            const targetUserId = result.beforeUserId;
            const claimantName = props.user.firstName ?? 'A teammate';
            after(async () => {
                const scheduleUrl = await resolveTeamScheduleUrl(result.teamId, event.slug);
                await new VolunteerNotifier().notify(targetUserId, {
                    emailSubject: `${event.shortName}: Your ${result.shiftName} shift was claimed`,
                    emailMarkdown:
                        `${claimantName} has claimed your **${result.shiftName}** shift, so it ` +
                        `has been removed from your schedule.\n\n` +
                        `[Open your schedule](${scheduleUrl})`,
                    smsMessage:
                        `${event.shortName}: ${claimantName} claimed your ${result.shiftName} ` +
                        'shift. It has been removed from your schedule.',
                });
            });
        }

        const redirect = `${getSchedulePath(event.slug, '/schedule')}?shift=${data.scheduleId}`;
        return { close: true, redirect, refresh: true, success: true };
    });
}
