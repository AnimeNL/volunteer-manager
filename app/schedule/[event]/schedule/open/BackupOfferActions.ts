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
import { readSetting, readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { kScheduleMutation, tSchedule, tScheduleLogs, tShifts } from '@lib/database';

/**
 * Zod schema describing the payload accepted by `offerBackupShift`.
 */
const kOfferBackupShiftData = z.object({
    event: z.string().nonempty(),
    startMs: z.number().int().positive(),
    teamId: z.number().int().positive(),
});

/**
 * Zod schema describing the payload accepted by `cancelBackupShift`.
 */
const kCancelBackupShiftData = z.object({
    event: z.string().nonempty(),
    scheduleId: z.number().int().positive(),
});

type BackupOfferResult =
    | { status: 'clash' }
    | { status: 'created'; scheduleId: number }
    | { status: 'daily-limit' }
    | { status: 'full' };

type BackupCancelResult =
    | { status: 'not-backup' }
    | { status: 'not-self-offered' }
    | { status: 'ok'; shiftName: string; teamName: string }
    | { status: 'past-cutoff' }
    | { status: 'past-or-active' }
    | { status: 'unavailable' };

const kBackupOfferErrors: Record<Exclude<BackupOfferResult['status'], 'created'>, string> = {
    clash: 'That window overlaps with another shift on your schedule.',
    'daily-limit': 'You’ve already reached the daily limit for extra backup shifts.',
    full: 'Enough volunteers have already signed up for that window.',
};

const kBackupCancelErrors: Record<Exclude<BackupCancelResult['status'], 'ok'>, string> = {
    'not-backup': 'Only backup shifts can be cancelled here.',
    'not-self-offered':
        'Only backup shifts you offered yourself can be cancelled. Please contact a team lead.',
    'past-cutoff':
        'This backup shift starts too soon to cancel here. Please contact a team lead.',
    'past-or-active': 'This backup shift has already started or finished.',
    unavailable: 'This backup shift is no longer on your schedule.',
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

/**
 * Server Action allowing a volunteer to cancel a future backup shift they offered themselves,
 * prior to the configured approval cut-off window.
 */
export async function cancelBackupShift(formData: unknown) {
    return executeServerAction(formData, kCancelBackupShiftData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, cutoffMinutesSetting ] =
            await Promise.all([
                requireScheduleAccess(props.authenticationContext, data.event),
                readSetting('schedule-shift-offer-approval-cutoff-minutes'),
            ]);

        if (!eventState)
            return { success: false, error: 'Schedule data is unavailable for this event.' };

        const cutoffMinutes = cutoffMinutesSetting ?? 30;
        const cutoffMs = cutoffMinutes > 0 ? cutoffMinutes * 60 * 1000 : 0;

        const result: BackupCancelResult = await db.transaction(async tx => {
            const row = await tx.selectFrom(tSchedule)
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.scheduleDeleted.isNull()))
                .select({
                    shiftId: tSchedule.shiftId,
                    start: tSchedule.scheduleTimeStart,
                    userId: tSchedule.userId,
                })
                .executeSelectNoneOrOne();

            if (!row || row.userId !== user.id || row.shiftId === undefined)
                return { status: 'unavailable' };

            const shift = eventState.shifts.getShift(row.shiftId);
            const team = shift ? eventState.volunteers.getTeam(shift.teamId) : undefined;
            if (!shift?.isBackup || !team)
                return { status: 'not-backup' };

            const msUntilStart = row.start.epochMilliseconds - currentTime.epochMilliseconds;
            if (msUntilStart <= 0)
                return { status: 'past-or-active' };

            if (cutoffMs > 0 && msUntilStart <= cutoffMs)
                return { status: 'past-cutoff' };

            const selfCreated = await tx.selectFrom(tScheduleLogs)
                .where(tScheduleLogs.eventId.equals(event.id)
                    .and(tScheduleLogs.scheduleId.equals(data.scheduleId))
                    .and(tScheduleLogs.mutation.equals(kScheduleMutation.Created))
                    .and(tScheduleLogs.mutationUserId.equals(user.id))
                    .and(tScheduleLogs.mutationAfterUserId.equals(user.id)))
                .selectOneColumn(tScheduleLogs.scheduleId)
                .limit(1)
                .executeSelectNoneOrOne();

            if (selfCreated === null || selfCreated === undefined)
                return { status: 'not-self-offered' };

            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleDeleted: tx.currentZonedDateTime(),
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(data.scheduleId)
                    .and(tSchedule.eventId.equals(event.id))
                    .and(tSchedule.userId.equals(user.id))
                    .and(tSchedule.scheduleDeleted.isNull())
                    .and(tSchedule.scheduleTimeStart.greaterThan(currentTime)))
                .executeUpdate();

            if (!affectedRows)
                return { status: 'unavailable' };

            await tx.insertInto(tScheduleLogs)
                .set({
                    eventId: event.id,
                    scheduleId: data.scheduleId,
                    mutation: kScheduleMutation.Deleted,
                    mutationBeforeShiftId: shift.id,
                    mutationBeforeUserId: user.id,
                    mutationUserId: user.id,
                })
                .executeInsert();

            return {
                status: 'ok',
                shiftName: shift.name,
                teamName: team.name,
            };
        });

        if (result.status !== 'ok')
            return { success: false, error: kBackupCancelErrors[result.status] };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleCancelBackup')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                shift: result.shiftName,
                team: result.teamName,
            });

        return { close: true, refresh: true, success: true };
    });
}
