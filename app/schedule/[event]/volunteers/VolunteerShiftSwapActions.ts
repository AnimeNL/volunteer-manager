// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { randomBytes } from 'node:crypto';
import { z } from 'zod/v4';

import type { EventState } from '@lib/event';
import type { User } from '@lib/auth/User';
import { LogBuilder } from '@lib/log';
import { VolunteerNotifier } from '@lib/reminders/VolunteerNotifier';
import { executeServerAction } from '@lib/serverAction';
import { getTeam, invalidateCache } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';
import db, { tSchedule, tScheduleLogs, tScheduleSwaps, tShifts, tShiftsCategories, tTeams }
    from '@lib/database';

import { kScheduleMutation, kScheduleSwapStatus } from '@lib/database';

const kCreateShiftSwapData = z.object({
    event: z.string().nonempty(),
    requesterScheduleId: z.number().int().positive(),
    targetScheduleId: z.number().int().positive(),
});

const kCancelShiftSwapData = z.object({
    event: z.string().nonempty(),
    swapId: z.number().int().positive(),
});

const kRespondShiftSwapData = z.object({
    accept: z.boolean(),
    event: z.string().nonempty(),
    token: z.string().min(8).max(64),
});

type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SwapLogType = 'ScheduleShiftSwapAccepted' | 'ScheduleShiftSwapCancelled' |
    'ScheduleShiftSwapDeclined' | 'ScheduleShiftSwapRequested';

function hasInMemoryOverlap(
    eventState: EventState, userId: number, startMs: number, endMs: number,
    excludeScheduleId: number): boolean
{
    return eventState.shifts.getAssignmentsForVolunteer(userId).some(assignment =>
        assignment.id !== excludeScheduleId &&
        assignment.startMs < endMs &&
        assignment.endMs > startMs);
}

function recordSwapLog(
    type: SwapLogType,
    initiator: User,
    params: { event: string; requesterShift: string; targetShift: string; team: string },
) {
    LogBuilder.for(type).withInitiatorUser(initiator).record(params);
}

function resolveShiftNames(
    eventState: EventState | undefined,
    teamId: number,
    requesterScheduleId: number,
    targetScheduleId: number,
) {
    const req = eventState?.shifts.getAssignment(requesterScheduleId);
    const tgt = eventState?.shifts.getAssignment(targetScheduleId);
    return {
        requesterShift: (req && eventState?.shifts.getShift(req.shiftId)?.name) ?? 'Shift',
        targetShift: (tgt && eventState?.shifts.getShift(tgt.shiftId)?.name) ?? 'Shift',
        team: eventState?.volunteers.getTeam(teamId)?.name ?? 'Unknown',
    };
}

function scheduleSwapOutcomeNotification(params: {
    accepted: boolean;
    eventShortName: string;
    eventSlug: string;
    requesterShift: string;
    requesterUserId: number;
    responderName: string;
    targetShift: string;
    teamId: number;
}) {
    after(async () => {
        const domain = (await getTeam(params.teamId))?.domain;
        const path = `/schedule/${params.eventSlug}/schedule`;
        const scheduleUrl = domain ? `https://${domain}${path}` : path;
        const outcome = params.accepted ? 'accepted' : 'declined';
        const detail = params.accepted
            ? `Your **${params.requesterShift}** shift has been swapped with ` +
                `**${params.targetShift}**.`
            : `Your offer to trade **${params.requesterShift}** for **${params.targetShift}** ` +
                'was declined. Your schedule has not been changed.';

        await new VolunteerNotifier().notify(params.requesterUserId, {
            emailSubject: `${params.eventShortName}: Shift swap ${outcome}`,
            emailMarkdown:
                `${params.responderName} ${outcome} your shift swap request.\n\n${detail}\n\n` +
                `[Open your schedule](${scheduleUrl})`,
            smsMessage:
                `${params.eventShortName}: ${params.responderName} ${outcome} your shift swap ` +
                `(${params.requesterShift} / ${params.targetShift}).`,
        });
    });
}

async function selectSwapShiftRow(tx: DatabaseTransaction, eventId: number, scheduleId: number) {
    return tx.selectFrom(tSchedule)
        .innerJoin(tShifts)
            .on(tShifts.shiftId.equals(tSchedule.shiftId).and(tShifts.shiftDeleted.isNull()))
        .innerJoin(tShiftsCategories)
            .on(tShiftsCategories.shiftCategoryId.equals(tShifts.shiftCategoryId))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tShifts.teamId))
        .where(tSchedule.scheduleId.equals(scheduleId)
            .and(tSchedule.eventId.equals(eventId))
            .and(tSchedule.scheduleDeleted.isNull()))
        .select({
            available: tSchedule.scheduleAvailable,
            countsContribution: tShiftsCategories.shiftCategoryCountContribution,
            enableShiftSwaps: tTeams.teamFlagEnableShiftSwaps,
            end: tSchedule.scheduleTimeEnd,
            offerRequested: tSchedule.scheduleOfferRequested,
            shiftId: tShifts.shiftId,
            shiftName: tShifts.shiftName,
            start: tSchedule.scheduleTimeStart,
            teamId: tTeams.teamId,
            teamName: tTeams.teamName,
            userId: tSchedule.userId,
        })
        .executeSelectNoneOrOne();
}

async function hasDatabaseOverlap(
    tx: DatabaseTransaction,
    eventId: number,
    userId: number,
    excludeScheduleId: number,
    start: Temporal.ZonedDateTime,
    end: Temporal.ZonedDateTime,
): Promise<boolean> {
    const id = await tx.selectFrom(tSchedule)
        .where(tSchedule.eventId.equals(eventId)
            .and(tSchedule.userId.equals(userId))
            .and(tSchedule.scheduleId.notEquals(excludeScheduleId))
            .and(tSchedule.scheduleDeleted.isNull())
            .and(tSchedule.scheduleTimeStart.lessThan(end))
            .and(tSchedule.scheduleTimeEnd.greaterThan(start)))
        .selectOneColumn(tSchedule.scheduleId)
        .limit(1)
        .executeSelectNoneOrOne();

    return id !== null && id !== undefined;
}

async function reassignShift(
    tx: DatabaseTransaction,
    scheduleId: number,
    fromUserId: number,
    toUserId: number,
    updatedBy: number,
) {
    await tx.update(tSchedule)
        .set({
            userId: toUserId,
            scheduleAvailable: false,
            scheduleOfferRequested: null,
            scheduleUpdatedBy: updatedBy,
            scheduleUpdated: tx.currentZonedDateTime(),
        })
        .where(tSchedule.scheduleId.equals(scheduleId)
            .and(tSchedule.userId.equals(fromUserId))
            .and(tSchedule.scheduleDeleted.isNull()))
        .executeUpdate();
}

/**
 * Server Action creating a shareable shift-swap invite link from the signed-in volunteer to a
 * same-team colleague. Does not lock the colleague's shift or send any unsolicited notification.
 */
export async function createShiftSwap(formData: unknown) {
    return executeServerAction(formData, kCreateShiftSwapData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, swapsEnabled ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readSetting('schedule-enable-shift-swaps'),
        ]);

        if (!eventState || !swapsEnabled)
            return { success: false, error: 'Shift swaps are not enabled for this event.' };

        const nowMs = currentTime.epochMilliseconds;
        const req = eventState.shifts.getAssignment(data.requesterScheduleId);
        if (!req || req.userId !== user.id || req.startMs <= nowMs)
            return { success: false, error: 'Your selected shift is no longer available to swap.' };

        const tgt = eventState.shifts.getAssignment(data.targetScheduleId);
        if (!tgt || tgt.userId === user.id || tgt.startMs <= nowMs)
            return { success: false, error: 'That shift is no longer available to swap.' };

        if (req.teamId !== tgt.teamId)
            return { success: false, error: 'You can only swap shifts within the same team.' };

        const team = eventState.volunteers.getTeam(req.teamId);
        if (!team?.enableShiftSwaps)
            return { success: false, error: 'Shift swaps are not enabled for this team.' };

        const reqShift = eventState.shifts.getShift(req.shiftId);
        const tgtShift = eventState.shifts.getShift(tgt.shiftId);
        if (!reqShift?.countsContribution || !tgtShift?.countsContribution)
            return { success: false, error: 'Only contributing shifts can be swapped.' };

        if (req.shiftId === tgt.shiftId && req.startMs === tgt.startMs && req.endMs === tgt.endMs)
            return { success: false, error: 'You’re already scheduled for this exact shift.' };

        if (req.available || req.offerRequestedMs !== undefined ||
            tgt.available || tgt.offerRequestedMs !== undefined)
        {
            return { success: false, error: 'Offered shifts cannot be swapped.' };
        }

        if (hasInMemoryOverlap(eventState, user.id, tgt.startMs, tgt.endMs, req.id) ||
            hasInMemoryOverlap(eventState, tgt.userId, req.startMs, req.endMs, tgt.id))
        {
            return { success: false, error: 'These shifts overlap with an existing shift.' };
        }

        const result = await db.transaction(async tx => {
            const tTargetSchedule = tSchedule.forUseInLeftJoinAs('target_schedule');
            const pendingRows = await tx.selectFrom(tScheduleSwaps)
                .leftJoin(tTargetSchedule)
                    .on(tTargetSchedule.scheduleId.equals(tScheduleSwaps.targetScheduleId)
                        .and(tTargetSchedule.eventId.equals(event.id))
                        .and(tTargetSchedule.scheduleDeleted.isNull()))
                .where(tScheduleSwaps.eventId.equals(event.id)
                    .and(tScheduleSwaps.requesterScheduleId.equals(req.id))
                    .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                .select({
                    liveTargetUserId: tTargetSchedule.userId,
                    requesterUserId: tScheduleSwaps.requesterUserId,
                    swapId: tScheduleSwaps.swapId,
                    targetStart: tTargetSchedule.scheduleTimeStart,
                    targetUserId: tScheduleSwaps.targetUserId,
                })
                .executeSelectMany();

            const staleSwapIds: number[] = [];
            for (const row of pendingRows) {
                const isActive =
                    row.requesterUserId === user.id &&
                    row.liveTargetUserId === row.targetUserId &&
                    row.targetStart !== undefined &&
                    row.targetStart !== null &&
                    row.targetStart.epochMilliseconds > nowMs;

                if (isActive)
                    return { error: 'You already have a pending swap for this shift.' };

                staleSwapIds.push(row.swapId);
            }

            if (staleSwapIds.length > 0) {
                await tx.update(tScheduleSwaps)
                    .set({
                        swapStatus: kScheduleSwapStatus.Cancelled,
                        swapResolved: tx.currentZonedDateTime(),
                    })
                    .where(tScheduleSwaps.swapId.in(staleSwapIds)
                        .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                    .executeUpdate();
            }

            const token = randomBytes(16).toString('base64url');
            const swapId = await tx.insertInto(tScheduleSwaps)
                .set({
                    swapToken: token,
                    eventId: event.id,
                    teamId: team.id,
                    requesterUserId: user.id,
                    requesterScheduleId: req.id,
                    targetUserId: tgt.userId,
                    targetScheduleId: tgt.id,
                    swapStatus: kScheduleSwapStatus.Pending,
                })
                .returningLastInsertedId()
                .executeInsert();

            return { swapId, token };
        });

        if ('error' in result)
            return { success: false, error: result.error };

        recordSwapLog('ScheduleShiftSwapRequested', props.user, {
            event: event.shortName,
            requesterShift: reqShift.name,
            targetShift: tgtShift.name,
            team: team.name,
        });

        const domain = (await getTeam(team.id))?.domain;
        const path = `/schedule/${event.slug}/swap/${result.token}`;
        return {
            refresh: true,
            success: true,
            swapId: result.swapId,
            swapUrl: domain ? `https://${domain}${path}` : path,
        };
    });
}

/**
 * Server Action allowing the requester to cancel their own pending shift-swap invite.
 */
export async function cancelShiftSwap(formData: unknown) {
    return executeServerAction(formData, kCancelShiftSwapData, async (data, props) => {
        const { event, eventState, user } = await requireScheduleAccess(
            props.authenticationContext, data.event);

        const existing = await db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.swapId.equals(data.swapId)
                .and(tScheduleSwaps.eventId.equals(event.id))
                .and(tScheduleSwaps.requesterUserId.equals(user.id))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .select({
                requesterScheduleId: tScheduleSwaps.requesterScheduleId,
                targetScheduleId: tScheduleSwaps.targetScheduleId,
                teamId: tScheduleSwaps.teamId,
            })
            .executeSelectNoneOrOne();

        if (!existing)
            return { success: false, error: 'This swap invite is no longer pending.' };

        const updated = await db.update(tScheduleSwaps)
            .set({
                swapStatus: kScheduleSwapStatus.Cancelled,
                swapResolved: db.currentZonedDateTime(),
            })
            .where(tScheduleSwaps.swapId.equals(data.swapId)
                .and(tScheduleSwaps.requesterUserId.equals(user.id))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .executeUpdate();

        if (!updated)
            return { success: false, error: 'This swap invite is no longer pending.' };

        recordSwapLog('ScheduleShiftSwapCancelled', props.user, {
            event: event.shortName,
            ...resolveShiftNames(
                eventState, existing.teamId, existing.requesterScheduleId,
                existing.targetScheduleId),
        });

        return { refresh: true, success: true };
    });
}

/**
 * Server Action allowing the intended recipient (`targetUserId`) to accept or decline a pending
 * shift-swap invite. Acceptance re-validates both shifts and swaps them atomically.
 */
export async function respondShiftSwap(formData: unknown) {
    return executeServerAction(formData, kRespondShiftSwapData, async (data, props) => {
        const [ { currentTime, event, eventState, user }, swapsEnabled ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readSetting('schedule-enable-shift-swaps'),
        ]);

        if (!swapsEnabled)
            return { success: false, error: 'Shift swaps are not enabled for this event.' };

        const swap = await db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.swapToken.equals(data.token)
                .and(tScheduleSwaps.eventId.equals(event.id)))
            .select({
                requesterScheduleId: tScheduleSwaps.requesterScheduleId,
                requesterUserId: tScheduleSwaps.requesterUserId,
                status: tScheduleSwaps.swapStatus,
                swapId: tScheduleSwaps.swapId,
                targetScheduleId: tScheduleSwaps.targetScheduleId,
                targetUserId: tScheduleSwaps.targetUserId,
                teamId: tScheduleSwaps.teamId,
            })
            .executeSelectNoneOrOne();

        if (!swap || swap.targetUserId !== user.id)
            return { success: false, error: 'This swap invite could not be found.' };

        if (swap.status !== kScheduleSwapStatus.Pending)
            return { success: false, error: 'This swap invite is no longer pending.' };

        if (!data.accept) {
            const updated = await db.update(tScheduleSwaps)
                .set({
                    swapStatus: kScheduleSwapStatus.Declined,
                    swapResolved: db.currentZonedDateTime(),
                })
                .where(tScheduleSwaps.swapId.equals(swap.swapId)
                    .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                .executeUpdate();

            if (!updated)
                return { success: false, error: 'This swap invite is no longer pending.' };

            const shiftNames = resolveShiftNames(
                eventState, swap.teamId, swap.requesterScheduleId, swap.targetScheduleId);
            recordSwapLog('ScheduleShiftSwapDeclined', props.user, {
                event: event.shortName,
                ...shiftNames,
            });
            scheduleSwapOutcomeNotification({
                accepted: false,
                eventShortName: event.shortName,
                eventSlug: event.slug,
                requesterShift: shiftNames.requesterShift,
                requesterUserId: swap.requesterUserId,
                responderName: props.user.firstName ?? 'Your teammate',
                targetShift: shiftNames.targetShift,
                teamId: swap.teamId,
            });

            return { refresh: true, success: true };
        }

        const result = await db.transaction(async tx => {
            const [ reqRow, tgtRow ] = await Promise.all([
                selectSwapShiftRow(tx, event.id, swap.requesterScheduleId),
                selectSwapShiftRow(tx, event.id, swap.targetScheduleId),
            ]);

            if (!reqRow || !tgtRow || reqRow.userId !== swap.requesterUserId ||
                tgtRow.userId !== swap.targetUserId || reqRow.teamId !== tgtRow.teamId)
            {
                return { error: 'One of these shifts has changed and can no longer be swapped.' };
            }

            if (!reqRow.enableShiftSwaps || !reqRow.countsContribution || !tgtRow.countsContribution)
                return { error: 'These shifts are no longer eligible for swapping.' };

            if (reqRow.available || reqRow.offerRequested !== undefined ||
                tgtRow.available || tgtRow.offerRequested !== undefined)
            {
                return {
                    error: 'One of these shifts is currently offered for cover and can no longer be swapped.',
                };
            }

            if (reqRow.shiftId === tgtRow.shiftId &&
                reqRow.start.epochMilliseconds === tgtRow.start.epochMilliseconds &&
                reqRow.end.epochMilliseconds === tgtRow.end.epochMilliseconds)
            {
                return { error: 'You’re already scheduled for this exact shift.' };
            }

            const nowMs = currentTime.epochMilliseconds;
            if (reqRow.start.epochMilliseconds <= nowMs || tgtRow.start.epochMilliseconds <= nowMs)
                return { error: 'One of these shifts has already started.' };

            const [ reqClash, tgtClash ] = await Promise.all([
                hasDatabaseOverlap(
                    tx, event.id, swap.requesterUserId, swap.requesterScheduleId,
                    tgtRow.start, tgtRow.end),
                hasDatabaseOverlap(
                    tx, event.id, swap.targetUserId, swap.targetScheduleId,
                    reqRow.start, reqRow.end),
            ]);

            if (reqClash || tgtClash)
                return { error: 'One of these shifts now overlaps with another shift.' };

            const marked = await tx.update(tScheduleSwaps)
                .set({
                    swapStatus: kScheduleSwapStatus.Accepted,
                    swapResolved: tx.currentZonedDateTime(),
                })
                .where(tScheduleSwaps.swapId.equals(swap.swapId)
                    .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                .executeUpdate();

            if (!marked)
                return { error: 'This swap invite is no longer pending.' };

            await reassignShift(
                tx, swap.requesterScheduleId, swap.requesterUserId, swap.targetUserId, user.id);
            await reassignShift(
                tx, swap.targetScheduleId, swap.targetUserId, swap.requesterUserId, user.id);

            await tx.insertInto(tScheduleLogs)
                .values([
                    {
                        eventId: event.id,
                        scheduleId: swap.requesterScheduleId,
                        mutation: kScheduleMutation.Swapped,
                        mutationBeforeShiftId: reqRow.shiftId,
                        mutationBeforeUserId: swap.requesterUserId,
                        mutationAfterUserId: swap.targetUserId,
                        mutationUserId: user.id,
                    },
                    {
                        eventId: event.id,
                        scheduleId: swap.targetScheduleId,
                        mutation: kScheduleMutation.Swapped,
                        mutationBeforeShiftId: tgtRow.shiftId,
                        mutationBeforeUserId: swap.targetUserId,
                        mutationAfterUserId: swap.requesterUserId,
                        mutationUserId: user.id,
                    },
                ])
                .executeInsert();

            return {
                requesterShift: reqRow.shiftName,
                targetShift: tgtRow.shiftName,
                team: tgtRow.teamName,
            };
        });

        if ('error' in result)
            return { success: false, error: result.error };

        invalidateCache('event.schedule', { eventId: event.id });
        recordSwapLog('ScheduleShiftSwapAccepted', props.user, {
            event: event.shortName,
            ...result,
        });
        scheduleSwapOutcomeNotification({
            accepted: true,
            eventShortName: event.shortName,
            eventSlug: event.slug,
            requesterShift: result.requesterShift,
            requesterUserId: swap.requesterUserId,
            responderName: props.user.firstName ?? 'Your teammate',
            targetShift: result.targetShift,
            teamId: swap.teamId,
        });

        return { refresh: true, success: true };
    });
}
