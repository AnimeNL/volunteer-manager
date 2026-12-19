// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { OpenShiftSelector, kBackupCoverageTarget, kBackupSlotDurationMs }
    from './OpenShiftSelector';
import { executeServerAction } from '@lib/serverAction';
import { getLogicalDate, toEventTime } from '../../lib/programTime';
import { getSchedulePath } from '../../lib/navigationTypes';
import { invalidateCache } from '@lib/cache';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { tSchedule, tScheduleLogs, tShifts } from '@lib/database';

import { kScheduleMutation } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerBackupShift`.
 */
const kOfferBackupShiftData = z.object({
    event: z.string().nonempty(),
    startMs: z.number().int().positive(),
    teamId: z.number().int().positive(),
});

type BackupOfferResult =
    | { status: 'clash' }
    | { status: 'created'; scheduleId: number }
    | { status: 'daily-limit' }
    | { status: 'full' };

const kBackupOfferErrors: Record<Exclude<BackupOfferResult['status'], 'created'>, string> = {
    clash: 'That window overlaps with another shift on your schedule.',
    'daily-limit': 'You’ve already reached the daily limit for extra backup shifts.',
    full: 'Enough volunteers have already signed up for that window.',
};

/**
 * Server Action allowing a volunteer to assign themselves to an available 1-hour backup window on
 * one of their eligible teams. Validates eligibility, whole-hour alignment, non-overlap, daily
 * limit, and the `< 3` coverage cap atomically inside a transaction.
 */
export async function offerBackupShift(formData: unknown) {
    return executeServerAction(formData, kOfferBackupShiftData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, settings ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readSettings([
                'schedule-backup-offers-daily-limit',
                'schedule-enable-backup-offers',
            ]),
        ]);

        if (!eventState || !settings['schedule-enable-backup-offers'])
            return { success: false, error: 'Backup offers are not enabled for this event.' };

        const eligibleTeamIds = OpenShiftSelector.getEligibleTeamIds(eventState, user.id);
        if (!eligibleTeamIds.has(data.teamId))
            return { success: false, error: 'You are not eligible to offer backup for this team.' };

        const shiftId = OpenShiftSelector.resolveTeamBackupShiftId(eventState, data.teamId);
        const shift = shiftId !== undefined ? eventState.shifts.getShift(shiftId) : undefined;
        const team = eventState.volunteers.getTeam(data.teamId);
        if (!shift || !team)
            return { success: false, error: 'No backup shift is configured for this team.' };

        const endMs = data.startMs + kBackupSlotDurationMs;
        if (data.startMs % kBackupSlotDurationMs !== 0 ||
            data.startMs <= currentTime.epochMilliseconds ||
            data.startMs < event.startTime.epochMilliseconds ||
            endMs > event.endTime.epochMilliseconds)
        {
            return { success: false, error: 'That 1-hour backup window is no longer valid.' };
        }

        const startTime = toEventTime(data.startMs, eventState.timeZone);
        if (OpenShiftSelector.isDuringBackupClosedHours(startTime)) {
            return {
                success: false,
                error: 'Backup shifts cannot be offered while the venue is closed.',
            };
        }

        const dailyLimit = settings['schedule-backup-offers-daily-limit'] ?? 2;
        const startUtc = Temporal.Instant.fromEpochMilliseconds(data.startMs)
            .toZonedDateTimeISO('UTC');
        const endUtc = Temporal.Instant.fromEpochMilliseconds(endMs).toZonedDateTimeISO('UTC');
        const targetLogicalDay = getLogicalDate(startTime);

        const teamBackupShiftIds = eventState.shifts.getShifts({ teamId: data.teamId })
            .filter(candidate => candidate.isBackup)
            .map(candidate => candidate.id);
        const allBackupShiftIds = dailyLimit > 0
            ? eventState.shifts.getShifts()
                .filter(candidate => candidate.isBackup)
                .map(candidate => candidate.id)
            : [];

        const result: BackupOfferResult = await db.transaction(async tx => {
            const overlappingId = await tx.selectFrom(tSchedule)
                .where(tSchedule.eventId.equals(event.id)
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.lessThan(endUtc))
                    .and(tSchedule.scheduleTimeEnd.greaterThan(startUtc)))
                .selectOneColumn(tSchedule.scheduleId)
                .limit(1)
                .executeSelectNoneOrOne();

            if (overlappingId !== null && overlappingId !== undefined)
                return { status: 'clash' };

            if (dailyLimit > 0 && allBackupShiftIds.length > 0) {
                const existingBackups = await tx.selectFrom(tSchedule)
                    .innerJoin(tShifts)
                        .on(tShifts.shiftId.equals(tSchedule.shiftId)
                            .and(tShifts.shiftDeleted.isNull()))
                    .where(tSchedule.eventId.equals(event.id)
                        .and(tSchedule.userId.equals(user.id))
                        .and(tSchedule.shiftId.in(allBackupShiftIds))
                        .and(tSchedule.scheduleDeleted.isNull()))
                    .selectOneColumn(tSchedule.scheduleTimeStart)
                    .executeSelectMany();

                let dayCount = 0;
                for (const existingStart of existingBackups) {
                    const existingDay = getLogicalDate(
                        toEventTime(existingStart.epochMilliseconds, eventState.timeZone));
                    if (existingDay.equals(targetLogicalDay))
                        dayCount++;
                }

                if (dayCount >= dailyLimit)
                    return { status: 'daily-limit' };
            }

            const existingCoverage = await tx.selectFrom(tSchedule)
                .where(tSchedule.eventId.equals(event.id)
                    .and(tSchedule.shiftId.in(teamBackupShiftIds))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.lessThan(endUtc))
                    .and(tSchedule.scheduleTimeEnd.greaterThan(startUtc)))
                .selectCountAll()
                .executeSelectOne();

            if (existingCoverage >= kBackupCoverageTarget)
                return { status: 'full' };

            const scheduleId = await tx.insertInto(tSchedule)
                .values({
                    userId: user.id,
                    eventId: event.id,
                    shiftId: shift.id,
                    scheduleAvailable: false,
                    scheduleTimeStart: startUtc,
                    scheduleTimeEnd: endUtc,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .returningLastInsertedId()
                .executeInsert();

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId,
                    mutation: kScheduleMutation.Created,
                    mutationAfterShiftId: shift.id,
                    mutationAfterUserId: user.id,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return { status: 'created', scheduleId };
        });

        if (result.status !== 'created')
            return { success: false, error: kBackupOfferErrors[result.status] };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleClaimShift')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                shift: shift.name,
                team: team.name,
            });

        const redirect = `${getSchedulePath(event.slug, '/schedule')}?shift=${result.scheduleId}`;
        return { close: true, redirect, refresh: true, success: true };
    });
}
