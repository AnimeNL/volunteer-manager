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
import { getTeam, invalidateCache } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { tSchedule, tScheduleLogs, tShifts, tTeams } from '@lib/database';

import { kScheduleMutation } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `claimOpenShift`.
 */
const kClaimOpenShiftData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

type ClaimTransactionResult =
    | {
        status: 'claimed';
        beforeUserId?: number;
        shiftName: string;
        teamId: number;
        teamName: string;
    }
    | { status: 'clash' }
    | { status: 'unavailable' };

const kClaimShiftErrors: Record<Exclude<ClaimTransactionResult['status'], 'claimed'>, string> = {
    clash: 'This shift overlaps with another shift on your schedule.',
    unavailable: 'This shift is no longer available. Someone else may have just claimed it.',
};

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

        const result: ClaimTransactionResult = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .innerJoin(tShifts)
                    .on(tShifts.shiftId.equals(tSchedule.shiftId)
                        .and(tShifts.shiftDeleted.isNull()))
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tShifts.teamId))
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleAvailable.equals(true))
                    .and(tSchedule.scheduleDeleted.isNull()))
                .select({
                    end: tSchedule.scheduleTimeEnd,
                    shiftId: tShifts.shiftId,
                    shiftName: tShifts.shiftName,
                    start: tSchedule.scheduleTimeStart,
                    teamId: tTeams.teamId,
                    teamName: tTeams.teamName,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row || !eligibleTeamIds.has(row.teamId) || row.userId === user.id)
                return { status: 'unavailable' };

            if (row.start.epochMilliseconds <= currentTime.epochMilliseconds)
                return { status: 'unavailable' };

            const overlappingId = await tx.selectFrom(tSchedule)
                .where(tSchedule.eventId.equals(event.id)
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.lessThan(row.end))
                    .and(tSchedule.scheduleTimeEnd.greaterThan(row.start)))
                .selectOneColumn(tSchedule.scheduleId)
                .limit(1)
                .executeSelectNoneOrOne();

            if (overlappingId !== null && overlappingId !== undefined)
                return { status: 'clash' };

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
                return { status: 'unavailable' };

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId: data.scheduleId,
                    mutation: kScheduleMutation.Updated,
                    mutationBeforeShiftId: row.shiftId,
                    mutationBeforeUserId: row.userId,
                    mutationAfterUserId: user.id,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return {
                status: 'claimed',
                beforeUserId: row.userId,
                shiftName: row.shiftName,
                teamId: row.teamId,
                teamName: row.teamName,
            };
        });

        if (result.status !== 'claimed')
            return { success: false, error: kClaimShiftErrors[result.status] };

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
                const domain = (await getTeam(result.teamId))?.domain;
                const path = getSchedulePath(event.slug, '/schedule');
                const scheduleUrl = domain ? `https://${domain}${path}` : path;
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
