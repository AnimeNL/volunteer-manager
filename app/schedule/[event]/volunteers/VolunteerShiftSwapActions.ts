// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { randomBytes } from 'node:crypto';
import { z } from 'zod/v4';

import type { EventState } from '@lib/event';
import { LogBuilder } from '@lib/log';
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

/**
 * Checks whether `userId` has any scheduled shift in `eventState` overlapping `[startMs, endMs)`,
 * ignoring `excludeScheduleId`.
 */
function hasInMemoryOverlap(
    eventState: EventState,
    userId: number,
    startMs: number,
    endMs: number,
    excludeScheduleId: number,
): boolean {
    for (const assignment of eventState.shifts.getAssignmentsForVolunteer(userId)) {
        if (assignment.id === excludeScheduleId)
            continue;
        if (assignment.startMs < endMs && assignment.endMs > startMs)
            return true;
    }

    return false;
}

/**
 * Resolves the swap invite URL using the environment domain associated with `teamId`.
 */
async function buildSwapInviteUrl(
    teamId: number,
    eventSlug: string,
    token: string,
): Promise<string> {
    const team = await getTeam(teamId);
    const path = `/schedule/${eventSlug}/swap/${token}`;
    return team?.domain ? `https://${team.domain}${path}` : path;
}

async function selectSwapShiftRow(
    tx: DatabaseTransaction,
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
            countsContribution: tShiftsCategories.shiftCategoryCountContribution,
            enableShiftSwaps: tTeams.teamFlagEnableShiftSwaps,
            end: tSchedule.scheduleTimeEnd,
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
    params: {
        end: Temporal.ZonedDateTime;
        eventId: number;
        excludeScheduleId: number;
        start: Temporal.ZonedDateTime;
        userId: number;
    },
): Promise<boolean> {
    const overlappingId = await tx.selectFrom(tSchedule)
        .where(tSchedule.eventId.equals(params.eventId)
            .and(tSchedule.userId.equals(params.userId))
            .and(tSchedule.scheduleId.notEquals(params.excludeScheduleId))
            .and(tSchedule.scheduleDeleted.isNull())
            .and(tSchedule.scheduleTimeStart.lessThan(params.end))
            .and(tSchedule.scheduleTimeEnd.greaterThan(params.start)))
        .selectOneColumn(tSchedule.scheduleId)
        .limit(1)
        .executeSelectNoneOrOne();

    return overlappingId !== null && overlappingId !== undefined;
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
        const requesterAssignment = eventState.shifts.getAssignment(data.requesterScheduleId);
        if (!requesterAssignment || requesterAssignment.userId !== user.id ||
            requesterAssignment.startMs <= nowMs)
        {
            return { success: false, error: 'Your selected shift is no longer available to swap.' };
        }

        const targetAssignment = eventState.shifts.getAssignment(data.targetScheduleId);
        if (!targetAssignment || targetAssignment.userId === user.id ||
            targetAssignment.startMs <= nowMs)
        {
            return { success: false, error: 'That shift is no longer available to swap.' };
        }

        if (requesterAssignment.teamId !== targetAssignment.teamId)
            return { success: false, error: 'You can only swap shifts within the same team.' };

        const team = eventState.volunteers.getTeam(requesterAssignment.teamId);
        if (!team?.enableShiftSwaps)
            return { success: false, error: 'Shift swaps are not enabled for this team.' };

        const requesterShift = eventState.shifts.getShift(requesterAssignment.shiftId);
        const targetShift = eventState.shifts.getShift(targetAssignment.shiftId);
        if (!requesterShift?.countsContribution || !targetShift?.countsContribution)
            return { success: false, error: 'Only contributing shifts can be swapped.' };

        if (requesterAssignment.available || requesterAssignment.offerRequestedMs !== undefined ||
            targetAssignment.available || targetAssignment.offerRequestedMs !== undefined)
        {
            return { success: false, error: 'Offered shifts cannot be swapped.' };
        }

        const requesterClashes = hasInMemoryOverlap(
            eventState, user.id, targetAssignment.startMs, targetAssignment.endMs,
            requesterAssignment.id);
        const targetClashes = hasInMemoryOverlap(
            eventState, targetAssignment.userId, requesterAssignment.startMs,
            requesterAssignment.endMs, targetAssignment.id);

        if (requesterClashes || targetClashes)
            return { success: false, error: 'These shifts overlap with an existing shift.' };

        const existingSwap = await db.selectFrom(tScheduleSwaps)
            .where(tScheduleSwaps.eventId.equals(event.id)
                .and(tScheduleSwaps.requesterScheduleId.equals(requesterAssignment.id))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .selectOneColumn(tScheduleSwaps.swapId)
            .limit(1)
            .executeSelectNoneOrOne();

        if (existingSwap !== null && existingSwap !== undefined)
            return { success: false, error: 'You already have a pending swap for this shift.' };

        const token = randomBytes(16).toString('base64url');
        const swapId = await db.insertInto(tScheduleSwaps)
            .set({
                swapToken: token,
                eventId: event.id,
                teamId: team.id,
                requesterUserId: user.id,
                requesterScheduleId: requesterAssignment.id,
                targetUserId: targetAssignment.userId,
                targetScheduleId: targetAssignment.id,
                swapStatus: kScheduleSwapStatus.Pending,
            })
            .returningLastInsertedId()
            .executeInsert();

        LogBuilder.for('ScheduleShiftSwapRequested')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                requesterShift: requesterShift.name,
                targetShift: targetShift.name,
                team: team.name,
            });

        const swapUrl = await buildSwapInviteUrl(team.id, event.slug, token);
        return { refresh: true, success: true, swapId, swapUrl };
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

        const affectedRows = await db.update(tScheduleSwaps)
            .set({
                swapStatus: kScheduleSwapStatus.Cancelled,
                swapResolved: db.currentZonedDateTime(),
            })
            .where(tScheduleSwaps.swapId.equals(data.swapId)
                .and(tScheduleSwaps.requesterUserId.equals(user.id))
                .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
            .executeUpdate();

        if (!affectedRows)
            return { success: false, error: 'This swap invite is no longer pending.' };

        const teamName = eventState?.volunteers.getTeam(existing.teamId)?.name ?? 'Unknown';
        const requesterAssignment = eventState?.shifts.getAssignment(existing.requesterScheduleId);
        const targetAssignment = eventState?.shifts.getAssignment(existing.targetScheduleId);

        LogBuilder.for('ScheduleShiftSwapCancelled')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                requesterShift:
                    (requesterAssignment &&
                        eventState?.shifts.getShift(requesterAssignment.shiftId)?.name) ?? 'Shift',
                targetShift:
                    (targetAssignment &&
                        eventState?.shifts.getShift(targetAssignment.shiftId)?.name) ?? 'Shift',
                team: teamName,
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
        const [ { currentTime, event, user }, swapsEnabled ] = await Promise.all([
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
            })
            .executeSelectNoneOrOne();

        if (!swap || swap.targetUserId !== user.id)
            return { success: false, error: 'This swap invite could not be found.' };

        if (swap.status !== kScheduleSwapStatus.Pending)
            return { success: false, error: 'This swap invite is no longer pending.' };

        if (!data.accept) {
            const declined = await db.transaction(async tx => {
                const [ requesterRow, targetRow ] = await Promise.all([
                    selectSwapShiftRow(tx, event.id, swap.requesterScheduleId),
                    selectSwapShiftRow(tx, event.id, swap.targetScheduleId),
                ]);

                const updated = await tx.update(tScheduleSwaps)
                    .set({
                        swapStatus: kScheduleSwapStatus.Declined,
                        swapResolved: tx.currentZonedDateTime(),
                    })
                    .where(tScheduleSwaps.swapId.equals(swap.swapId)
                        .and(tScheduleSwaps.swapStatus.equals(kScheduleSwapStatus.Pending)))
                    .executeUpdate();

                if (!updated)
                    return undefined;

                return {
                    requesterShift: requesterRow?.shiftName ?? 'Shift',
                    targetShift: targetRow?.shiftName ?? 'Shift',
                    teamName: targetRow?.teamName ?? requesterRow?.teamName ?? 'Unknown',
                };
            });

            if (!declined)
                return { success: false, error: 'This swap invite is no longer pending.' };

            LogBuilder.for('ScheduleShiftSwapDeclined')
                .withInitiatorUser(props.user)
                .record({
                    event: event.shortName,
                    requesterShift: declined.requesterShift,
                    targetShift: declined.targetShift,
                    team: declined.teamName,
                });

            return { refresh: true, success: true };
        }

        const result = await db.transaction(async tx => {
            const [ requesterRow, targetRow ] = await Promise.all([
                selectSwapShiftRow(tx, event.id, swap.requesterScheduleId),
                selectSwapShiftRow(tx, event.id, swap.targetScheduleId),
            ]);

            if (!requesterRow || !targetRow ||
                requesterRow.userId !== swap.requesterUserId ||
                targetRow.userId !== swap.targetUserId ||
                requesterRow.teamId !== targetRow.teamId)
            {
                return { error: 'One of these shifts has changed and can no longer be swapped.' };
            }

            if (!requesterRow.enableShiftSwaps || !requesterRow.countsContribution ||
                !targetRow.countsContribution)
            {
                return { error: 'These shifts are no longer eligible for swapping.' };
            }

            const nowMs = currentTime.epochMilliseconds;
            if (requesterRow.start.epochMilliseconds <= nowMs ||
                targetRow.start.epochMilliseconds <= nowMs)
            {
                return { error: 'One of these shifts has already started.' };
            }

            const [ requesterClash, targetClash ] = await Promise.all([
                hasDatabaseOverlap(tx, {
                    end: targetRow.end,
                    eventId: event.id,
                    excludeScheduleId: swap.requesterScheduleId,
                    start: targetRow.start,
                    userId: swap.requesterUserId,
                }),
                hasDatabaseOverlap(tx, {
                    end: requesterRow.end,
                    eventId: event.id,
                    excludeScheduleId: swap.targetScheduleId,
                    start: requesterRow.start,
                    userId: swap.targetUserId,
                }),
            ]);

            if (requesterClash || targetClash)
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

            await tx.update(tSchedule)
                .set({
                    userId: swap.targetUserId,
                    scheduleAvailable: false,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(swap.requesterScheduleId)
                    .and(tSchedule.userId.equals(swap.requesterUserId))
                    .and(tSchedule.scheduleDeleted.isNull()))
                .executeUpdate();

            await tx.update(tSchedule)
                .set({
                    userId: swap.requesterUserId,
                    scheduleAvailable: false,
                    scheduleOfferRequested: null,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(swap.targetScheduleId)
                    .and(tSchedule.userId.equals(swap.targetUserId))
                    .and(tSchedule.scheduleDeleted.isNull()))
                .executeUpdate();

            await tx.insertInto(tScheduleLogs)
                .values([
                    {
                        eventId: event.id,
                        scheduleId: swap.requesterScheduleId,
                        mutation: kScheduleMutation.Swapped,
                        mutationBeforeShiftId: requesterRow.shiftId,
                        mutationBeforeUserId: swap.requesterUserId,
                        mutationAfterUserId: swap.targetUserId,
                        mutationUserId: user.id,
                    },
                    {
                        eventId: event.id,
                        scheduleId: swap.targetScheduleId,
                        mutation: kScheduleMutation.Swapped,
                        mutationBeforeShiftId: targetRow.shiftId,
                        mutationBeforeUserId: swap.targetUserId,
                        mutationAfterUserId: swap.requesterUserId,
                        mutationUserId: user.id,
                    },
                ])
                .executeInsert();

            return {
                requesterShift: requesterRow.shiftName,
                targetShift: targetRow.shiftName,
                teamName: targetRow.teamName,
            };
        });

        if ('error' in result)
            return { success: false, error: result.error };

        invalidateCache('event.schedule', { eventId: event.id });

        LogBuilder.for('ScheduleShiftSwapAccepted')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                requesterShift: result.requesterShift,
                targetShift: result.targetShift,
                team: result.teamName,
            });

        return { refresh: true, success: true };
    });
}
