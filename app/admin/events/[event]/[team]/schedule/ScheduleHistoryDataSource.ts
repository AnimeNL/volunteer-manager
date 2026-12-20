// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import type { ScheduleMutation } from '@lib/database';
import { createDataSource, withContext, withRowModel } from '@app/admin/components/DataTable';
import { formatDate } from '@lib/Temporal';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tSchedule, tScheduleLogs, tShifts, tUsers } from '@lib/database';

import { kEventTransformer, kTeamTransformer } from '@app/admin/components/DataTable';
import { kScheduleMutation } from '@lib/database';

/**
 * Type definition of the information contained for a mutation.
 */
interface MutationInfo {
    mutation: ScheduleMutation;

    beforeShift?: string;
    beforeTimeStart?: Temporal.ZonedDateTime;
    beforeTimeEnd?: Temporal.ZonedDateTime;
    beforeUser?: string;

    afterShift?: string;
    afterTimeStart?: Temporal.ZonedDateTime;
    afterTimeEnd?: Temporal.ZonedDateTime;
    afterUser?: string;
}

/**
 * Formats the given `mutation` into a human-readable string. This considers all of the important
 * permutations that can be made to the schedule, clarifying to the reader what has changed.
 */
function formatMutation(mutation: MutationInfo, timezone: string): string {
    const beforeShiftName = mutation.beforeShift ?? 'unassigned';
    const afterShiftName = mutation.afterShift ?? 'unassigned';

    switch (mutation.mutation) {
        case kScheduleMutation.Created:
            return mutation.afterUser
                ? `Created a new shift for ${mutation.afterUser}`
                : `Created an unassigned ${afterShiftName} shift`;

        case kScheduleMutation.Deleted:
            return mutation.beforeUser
                ? `Removed a ${beforeShiftName} shift for ${mutation.beforeUser}`
                : `Removed an unassigned ${beforeShiftName} shift`;

        case kScheduleMutation.Updated: {
            if (!!mutation.afterShift && mutation.beforeShift !== mutation.afterShift) {
                const target = mutation.afterUser ?? mutation.beforeUser ?? 'unassigned';
                return `Changed a ${beforeShiftName} shift to a ${afterShiftName} shift ` +
                    `for ${target}`;
            }

            if (!!mutation.afterUser && mutation.beforeUser !== mutation.afterUser) {
                return mutation.beforeUser
                    ? `Moved a ${beforeShiftName} shift from ${mutation.beforeUser} ` +
                        `to ${mutation.afterUser}`
                    : `Assigned an unassigned ${beforeShiftName} shift to ${mutation.afterUser}`;
            }

            const beforeTimeStart = mutation.beforeTimeStart?.withTimeZone(timezone);
            const beforeTimeEnd = mutation.beforeTimeEnd?.withTimeZone(timezone);
            const afterTimeStart = mutation.afterTimeStart?.withTimeZone(timezone);
            const afterTimeEnd = mutation.afterTimeEnd?.withTimeZone(timezone);

            if (!!beforeTimeStart && !!afterTimeStart && !!beforeTimeEnd && !!afterTimeEnd) {
                return `Moved a ${beforeShiftName} shift for ${mutation.beforeUser} from ` +
                    `${formatDate(beforeTimeStart, 'ddd HH:mm')}–` +
                    `${formatDate(beforeTimeEnd, 'HH:mm')} to ` +
                    `${formatDate(afterTimeStart, 'ddd HH:mm')}–` +
                    `${formatDate(afterTimeEnd, 'HH:mm')}`;

            } else if (!!beforeTimeStart && !!afterTimeStart) {
                return `Changed a ${beforeShiftName} shift for ${mutation.beforeUser} to begin ` +
                    `at ${formatDate(afterTimeStart, 'HH:mm')} instead of ` +
                    `${formatDate(beforeTimeStart, 'HH:mm [on] dddd')}`;

            } else if (!!beforeTimeEnd && !!afterTimeEnd) {
                return `Changed a ${beforeShiftName} shift for ${mutation.beforeUser} to end ` +
                    `at ${formatDate(afterTimeEnd, 'HH:mm')} instead of ` +
                    `${formatDate(beforeTimeEnd, 'HH:mm [on] dddd')}`;
            }

            if (!!mutation.beforeUser && !mutation.afterUser) {
                return `Made a ${beforeShiftName} shift from ${mutation.beforeUser} unassigned`;
            }

            break;
        }

        case kScheduleMutation.Offered:
            return `Offered a ${beforeShiftName} shift`;

        case kScheduleMutation.OfferCancelled:
            return `Withdrew the offer for a ${beforeShiftName} shift`;

        case kScheduleMutation.OfferDismissed:
            return mutation.beforeUser
                ? `Dismissed the ${beforeShiftName} shift offer for ${mutation.beforeUser}`
                : `Dismissed the offer for a ${beforeShiftName} shift`;

        case kScheduleMutation.Opened:
            return mutation.beforeUser
                ? `Marked a ${beforeShiftName} shift for ${mutation.beforeUser} as open`
                : `Marked an unassigned ${beforeShiftName} shift as open`;

        case kScheduleMutation.Closed:
            return mutation.beforeUser
                ? `Marked a ${beforeShiftName} shift for ${mutation.beforeUser} as no longer open`
                : `Marked an unassigned ${beforeShiftName} shift as no longer open`;

        case kScheduleMutation.Swapped:
            return mutation.beforeUser && mutation.afterUser
                ? `Swapped a ${beforeShiftName} shift from ${mutation.beforeUser} ` +
                    `to ${mutation.afterUser}`
                : `Swapped a ${beforeShiftName} shift`;
    }

    return 'Unknown mutation';
}

/**
 * Data source for recent changes made to a team's schedule.
 */
export const scheduleHistoryDataSource =
    createDataSource('admin/event/team/schedule/history', withContext({
        /**
         * Event for which the schedule history should be obtained.
         */
        event: kEventTransformer,

        /**
         * Team for which the schedule history should be obtained.
         */
        team: kTeamTransformer,

        /**
         * Optional ID of the scheduled shift for which history should be shown.
         */
        scheduleId: z.number().optional(),

    }), withRowModel({
        /**
         * Unique ID of the history entry as it exists in the database.
         */
        id: z.number(),

        /**
         * Date and time at which the mutation was made, in UTC.
         */
        date: z.string(),

        /**
         * User who made this mutation.
         */
        user: z.object({
            id: z.number(),
            name: z.string(),
        }),

        /**
         * The mutation that happened, formatted as a human-readable string.
         */
        mutation: z.string(),

    }), {
        async authorize(operation, props, context) {
            await requireAuthenticationWithEventAndTeam(
                props.authenticationContext, context.event.slug, context.team.slug, {
                    permission: 'volunteers.schedules',
                    operation: 'read',
                });
        },

        async list(params, props, context) {
            const beforeShiftsJoin = tShifts.forUseInLeftJoinAs('bsj');
            const afterShiftsJoin = tShifts.forUseInLeftJoinAs('asj');

            const beforeUserJoin = tUsers.forUseInLeftJoinAs('buj');
            const afterUserJoin = tUsers.forUseInLeftJoinAs('auj');

            const shiftsJoin = tShifts.forUseInLeftJoin();

            const mutations = await db.selectFrom(tScheduleLogs)
                .innerJoin(tUsers)
                    .on(tUsers.userId.equals(tScheduleLogs.mutationUserId))
                .innerJoin(tSchedule)
                    .on(tSchedule.scheduleId.equals(tScheduleLogs.scheduleId))
                .leftJoin(beforeShiftsJoin)
                    .on(beforeShiftsJoin.shiftId.equals(tScheduleLogs.mutationBeforeShiftId))
                .leftJoin(afterShiftsJoin)
                    .on(afterShiftsJoin.shiftId.equals(tScheduleLogs.mutationAfterShiftId))
                .leftJoin(beforeUserJoin)
                    .on(beforeUserJoin.userId.equals(tScheduleLogs.mutationBeforeUserId))
                .leftJoin(afterUserJoin)
                    .on(afterUserJoin.userId.equals(tScheduleLogs.mutationAfterUserId))
                .leftJoin(shiftsJoin)
                    .on(shiftsJoin.shiftId.equals(tSchedule.shiftId))
                .where(tScheduleLogs.eventId.equals(context.event.id)
                    .and(tScheduleLogs.scheduleId.equalsIfValue(context.scheduleId))
                    .and(shiftsJoin.teamId.equals(context.team.id)
                        .or(tSchedule.shiftId.isNull())))
                .select({
                    id: tScheduleLogs.mutationId,
                    date: db.dateTimeAsString(tScheduleLogs.mutationDate),
                    user: {
                        id: tUsers.userId,
                        name: tUsers.name,
                    },

                    mutation: tScheduleLogs.mutation,

                    beforeShift: beforeShiftsJoin.shiftName,
                    beforeTimeStart: tScheduleLogs.mutationBeforeTimeStart,
                    beforeTimeEnd: tScheduleLogs.mutationBeforeTimeEnd,
                    beforeUser: beforeUserJoin.name,

                    afterShift: afterShiftsJoin.shiftName,
                    afterTimeStart: tScheduleLogs.mutationAfterTimeStart,
                    afterTimeEnd: tScheduleLogs.mutationAfterTimeEnd,
                    afterUser: afterUserJoin.name,
                })
                .orderBy('date', 'desc')
                .limit(params.page.limit)
                    .offset(params.page.offset)
                .executeSelectPage();

            return {
                rowCount: mutations.count,
                rows: mutations.data.map(mutation => ({
                    id: mutation.id,
                    date: mutation.date,
                    user: mutation.user,
                    mutation: formatMutation(mutation, context.event.timeZone),
                })),
            };
        },
    });

export type ScheduleHistoryDataSource = typeof scheduleHistoryDataSource;
