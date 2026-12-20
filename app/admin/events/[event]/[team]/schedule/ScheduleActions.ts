// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import type { CachedEvent } from '@lib/cache';
import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import type { ScheduleMutation } from '@lib/database';
import { ScheduleChangeDiffer } from './ScheduleChangeDiffer';
import { determineAvailability, validateTime } from './fn/determineAvailability';
import { executeServerAction } from '@lib/serverAction';
import { getShiftsForEvent } from '@app/admin/lib/getShiftsForEvent';
import { invalidateCache } from '@lib/cache';
import { isAfter } from '@lib/Temporal';
import { loadScheduleChangeInputs } from './fn/loadScheduleChangeInputs';
import { loadVolunteerReminderChannels } from '@lib/reminders/loadVolunteerReminderChannels';
import { readSetting, readSettings } from '@lib/Settings';
import { requireAuthentication, requireAuthenticationWithEventAndTeam } from '@lib/auth';
import { writeUserSetting, writeUserSettings } from '@lib/UserSettings';
import db, { tActivities, tActivitiesTimeslots, tRoles, tSchedule, tScheduleLogs, tShifts, tUsers,
    tUsersEvents, tUsersEventsPreferencesAvailability } from '@lib/database';

import type { kServiceHoursProperty } from '@app/(registration)/registration/[slug]/application/ApplicationActions';
import { kRegistrationStatus, kScheduleMutation } from '@lib/database';
import { kTemporalPlainDate, kTemporalZonedDateTime } from '@lib/ZodHelpers';

/**
 * Synthetic resource ID representing the unassigned "Open shifts" row at the bottom of the admin
 * schedule timeline. Real user IDs auto-increment from 1.
 */
const kOpenShiftsResourceId = 0;

/**
 * Loads a team-scoped schedule entry from `tSchedule` if it exists and belongs to `teamId` (either
 * via the assigned volunteer's participation or, for unassigned shifts, via the shift's team).
 */
async function loadTeamScheduleEntry(eventId: number, teamId: number, scheduleId: number) {
    const usersEventsJoin = tUsersEvents.forUseInLeftJoin();
    const shiftsJoin = tShifts.forUseInLeftJoin();

    return db.selectFrom(tSchedule)
        .leftJoin(usersEventsJoin)
            .on(usersEventsJoin.userId.equals(tSchedule.userId)
                .and(usersEventsJoin.eventId.equals(tSchedule.eventId))
                .and(usersEventsJoin.teamId.equals(teamId)))
        .leftJoin(shiftsJoin)
            .on(shiftsJoin.shiftId.equals(tSchedule.shiftId))
        .where(tSchedule.scheduleId.equals(scheduleId)
            .and(tSchedule.eventId.equals(eventId))
            .and(tSchedule.scheduleDeleted.isNull())
            .and(usersEventsJoin.teamId.equals(teamId).or(
                tSchedule.userId.isNull().and(
                    tSchedule.shiftId.isNull().or(shiftsJoin.teamId.equals(teamId))))))
        .select({
            userId: tSchedule.userId,
            shiftId: tSchedule.shiftId,
            available: tSchedule.scheduleAvailable,
            offerRequested: tSchedule.scheduleOfferRequested,
            start: tSchedule.scheduleTimeStart,
            end: tSchedule.scheduleTimeEnd,
        })
        .executeSelectNoneOrOne();
}

/**
 * Validates that `userId` is an accepted volunteer in `teamId` and can be scheduled for `shift`.
 */
async function validateVolunteerShiftAssignment(
    event: CachedEvent,
    teamId: number,
    userId: number,
    shift: z.infer<typeof kScheduleShiftData>,
    ignoreShift?: number,
): Promise<{ volunteerId: number } | { error: string }> {
    const availabilityPreferencesJoin =
        tUsersEventsPreferencesAvailability.forUseInLeftJoin();

    const volunteer = await db.selectFrom(tUsersEvents)
        .leftJoin(availabilityPreferencesJoin)
            .on(availabilityPreferencesJoin.userId.equals(tUsersEvents.userId)
                .and(availabilityPreferencesJoin.eventId.equals(tUsersEvents.eventId))
                .and(availabilityPreferencesJoin.teamId.equals(tUsersEvents.teamId))
                .and(availabilityPreferencesJoin.preferenceVersionIsLatest.equals(true)))
        .where(tUsersEvents.userId.equals(userId)
            .and(tUsersEvents.eventId.equals(event.id))
            .and(tUsersEvents.teamId.equals(teamId))
            .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
        .select({
            id: tUsersEvents.userId,
            availabilityExceptions: availabilityPreferencesJoin.availabilityExceptions,
            availabilityTimeslots: availabilityPreferencesJoin.availabilityTimeslots,
        })
        .executeSelectNoneOrOne();

    if (!volunteer)
        return { error: 'The selected volunteer is not part of this team' };

    if (!await isValidShift(event, volunteer, shift, ignoreShift))
        return { error: 'Cannot schedule a shift at that time for the volunteer' };

    return { volunteerId: volunteer.id };
}

/**
 * Zod schema describing the shift payload for creating or updating a schedule entry.
 */
const kScheduleShiftData = z.object({
    /**
     * User ID of the volunteer to whom the shift belongs, or `0` for an unassigned open shift.
     */
    userId: z.number(),

    /**
     * Unique ID of the defined shift, as it exists in the database.
     */
    shiftId: z.number().optional(),

    /**
     * Whether the shift is marked as available for volunteers to claim.
     */
    available: z.boolean().optional(),

    /**
     * Whether the volunteer has requested to offer this shift (pass `false` to dismiss).
     */
    offerRequested: z.boolean().optional(),

    /**
     * Time at which the shift will start.
     */
    start: kTemporalZonedDateTime,

    /**
     * Time at which the shift will finish.
     */
    end: kTemporalZonedDateTime,
});

/**
 * Server Action that allows leaders to create a new schedule entry.
 */
export async function createScheduleEntry(eventSlug: string, teamSlug: string, shiftData: unknown) {
    return executeServerAction(shiftData, kScheduleShiftData, async (shift, props) => {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        if (!isAfter(shift.end, shift.start)) {
            return {
                success: false,
                error: 'The shift ends before it starts. Please tell Peter how you did this!',
            };
        }

        let volunteerId: number | undefined;
        let scheduleAvailable = !!shift.available;

        if (shift.userId === kOpenShiftsResourceId) {
            if (!await readSetting('schedule-enable-open-shifts'))
                return { success: false, error: 'Open shifts are not enabled' };

            scheduleAvailable = true;
        } else {
            const validation = await validateVolunteerShiftAssignment(
                event, team.id, shift.userId, shift);
            if ('error' in validation)
                return { success: false, error: validation.error };

            volunteerId = validation.volunteerId;
        }

        await db.transaction(async tx => {
            const scheduleId = await tx.insertInto(tSchedule)
                .set({
                    userId: volunteerId,
                    eventId: event.id,
                    shiftId: shift.shiftId,
                    scheduleAvailable,
                    scheduleTimeStart: shift.start,
                    scheduleTimeEnd: shift.end,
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
                    mutationAfterShiftId: shift.shiftId,
                    mutationAfterTimeStart: shift.start,
                    mutationAfterTimeEnd: shift.end,
                    mutationAfterUserId: volunteerId,
                    mutationUserId: user.id,
                })
                .executeInsert();
        });

        invalidateCache('event.schedule', { eventId: event.id });

        return { success: true };
    });
}

/**
 * Zod schema describing the schedule entry ID to delete.
 */
const kDeleteScheduleEntryData = z.object({
    id: z.union([ z.number(), z.string() ]),
});

/**
 * Server Action that allows leaders to delete a schedule entry.
 */
export async function deleteScheduleEntry(
    eventSlug: string, teamSlug: string, id: number | string)
{
    return executeServerAction({ id }, kDeleteScheduleEntryData, async (data, props) => {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        const scheduleId = typeof data.id === 'number' ? data.id : parseInt(data.id, 10);
        if (!Number.isSafeInteger(scheduleId))
            return { success: false, error: 'The selected shift has not been saved yet' };

        const scheduledShift = await loadTeamScheduleEntry(event.id, team.id, scheduleId);
        if (!scheduledShift)
            notFound();

        const affectedRows = await db.transaction(async tx => {
            const affectedRows = await tx.update(tSchedule)
                .set({
                    scheduleDeleted: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(scheduleId)
                    .and(tSchedule.eventId.equals(event.id)))
                .executeUpdate();

            if (!!affectedRows) {
                await tx.insertInto(tScheduleLogs)
                    .set({
                        eventId: event.id,
                        scheduleId,
                        mutation: kScheduleMutation.Deleted,
                        mutationBeforeShiftId: scheduledShift.shiftId,
                        mutationBeforeTimeStart: scheduledShift.start,
                        mutationBeforeTimeEnd: scheduledShift.end,
                        mutationBeforeUserId: scheduledShift.userId,
                        mutationUserId: user.id,
                    })
                    .executeInsert();
            }

            return affectedRows;
        });

        if (affectedRows)
            invalidateCache('event.schedule', { eventId: event.id });

        return { success: !!affectedRows };
    });
}

/**
 * Zod schema describing the data for updating a schedule entry.
 */
const kUpdateScheduleEntryData = z.object({
    id: z.union([ z.number(), z.string() ]),
    shift: kScheduleShiftData,
});

/**
 * Server Action that allows leaders to update a schedule entry.
 */
export async function updateScheduleEntry(
    eventSlug: string, teamSlug: string, id: number | string, shiftData: unknown)
{
    return executeServerAction(
        { id, shift: shiftData }, kUpdateScheduleEntryData, async (data, props) =>
    {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        const scheduleId = typeof data.id === 'number' ? data.id : parseInt(data.id, 10);
        if (!Number.isSafeInteger(scheduleId))
            return { success: false, error: 'The selected shift has not been saved yet' };

        const shift = await loadTeamScheduleEntry(event.id, team.id, scheduleId);
        if (!shift)
            return { success: false, error: 'The selected shift does not exist anymore' };

        if (!isAfter(data.shift.end, data.shift.start)) {
            return {
                success: false,
                error: 'The shift ends before it starts. Please tell Peter how you did this!',
            };
        }

        let targetUserId: number | undefined;
        let scheduleAvailable: boolean;

        if (data.shift.userId === kOpenShiftsResourceId) {
            if (!await readSetting('schedule-enable-open-shifts'))
                return { success: false, error: 'Open shifts are not enabled' };

            targetUserId = undefined;
            scheduleAvailable = true;
        } else {
            const validation = await validateVolunteerShiftAssignment(
                event, team.id, data.shift.userId, data.shift, /* ignoreShift= */ scheduleId);
            if ('error' in validation)
                return { success: false, error: validation.error };

            targetUserId = data.shift.userId;
            if (data.shift.available !== undefined)
                scheduleAvailable = data.shift.available;
            else if (shift.userId !== targetUserId)
                scheduleAvailable = false;
            else
                scheduleAvailable = shift.available;
        }

        const clearOffer =
            targetUserId === undefined ||
            scheduleAvailable ||
            shift.userId !== targetUserId ||
            data.shift.offerRequested === false;

        const affectedRows = await db.transaction(async tx => {
            const affectedRows = await tx.update(tSchedule)
                .setIfValue({
                    shiftId: data.shift.shiftId,
                })
                .set({
                    userId: targetUserId,
                    scheduleAvailable,
                    scheduleOfferRequested: clearOffer ? null : (shift.offerRequested ?? null),
                    scheduleTimeStart: data.shift.start,
                    scheduleTimeEnd: data.shift.end,
                    scheduleUpdatedBy: user.id,
                    scheduleUpdated: tx.currentZonedDateTime(),
                })
                .where(tSchedule.scheduleId.equals(scheduleId)
                    .and(tSchedule.eventId.equals(event.id)))
                .executeUpdate();

            if (!!affectedRows) {
                const mutationBeforeShiftId = shift.shiftId;
                let mutationAfterShiftId: number | undefined;

                if (shift.shiftId !== data.shift.shiftId)
                    mutationAfterShiftId = data.shift.shiftId;

                let mutationBeforeTimeStart: Temporal.ZonedDateTime | undefined;
                let mutationBeforeTimeEnd: Temporal.ZonedDateTime | undefined;
                let mutationAfterTimeStart: Temporal.ZonedDateTime | undefined;
                let mutationAfterTimeEnd: Temporal.ZonedDateTime | undefined;

                if (Temporal.ZonedDateTime.compare(shift.start, data.shift.start) !== 0) {
                    mutationBeforeTimeStart = shift.start;
                    mutationAfterTimeStart = data.shift.start;
                }

                if (Temporal.ZonedDateTime.compare(shift.end, data.shift.end) !== 0) {
                    mutationBeforeTimeEnd = shift.end;
                    mutationAfterTimeEnd = data.shift.end;
                }

                const mutationBeforeUserId = shift.userId;
                let mutationAfterUserId: number | undefined;

                if (shift.userId !== targetUserId)
                    mutationAfterUserId = targetUserId;

                const hasFieldMutation =
                    mutationAfterShiftId !== undefined ||
                    mutationAfterTimeStart !== undefined ||
                    mutationAfterTimeEnd !== undefined ||
                    shift.userId !== targetUserId;

                if (hasFieldMutation) {
                    await tx.insertInto(tScheduleLogs)
                        .set({
                            eventId: event.id,
                            scheduleId,
                            mutation: kScheduleMutation.Updated,
                            mutationBeforeShiftId,
                            mutationBeforeTimeStart,
                            mutationBeforeTimeEnd,
                            mutationBeforeUserId,
                            mutationAfterShiftId,
                            mutationAfterTimeStart,
                            mutationAfterTimeEnd,
                            mutationAfterUserId,
                            mutationUserId: user.id,
                        })
                        .executeInsert();
                } else {
                    let secondaryMutation: ScheduleMutation | undefined;
                    if (!shift.available && scheduleAvailable)
                        secondaryMutation = kScheduleMutation.Opened;
                    else if (shift.available && !scheduleAvailable)
                        secondaryMutation = kScheduleMutation.Closed;
                    else if (shift.offerRequested !== undefined && clearOffer)
                        secondaryMutation = kScheduleMutation.OfferDismissed;

                    if (secondaryMutation) {
                        await tx.insertInto(tScheduleLogs)
                            .set({
                                eventId: event.id,
                                scheduleId,
                                mutation: secondaryMutation,
                                mutationBeforeShiftId: shift.shiftId,
                                mutationBeforeUserId: shift.userId,
                                mutationAfterUserId: targetUserId,
                                mutationUserId: user.id,
                            })
                            .executeInsert();
                    }
                }
            }

            return affectedRows;
        });

        if (affectedRows)
            invalidateCache('event.schedule', { eventId: event.id });

        return { success: !!affectedRows };
    });
}

/**
 * Zod schema describing the user settings that can be persisted for the schedule tool.
 */
const kUpdateScheduleSettingsData = z.object({
    date: z.string().optional(),
    expandSections: z.string().optional(),
    inclusiveShifts: z.boolean().optional(),
    muteNotifications: z.boolean().optional(),
});

/**
 * Server Action through which user settings for the schedule tool can be persisted.
 */
export async function updateScheduleSettings(
    settings: z.infer<typeof kUpdateScheduleSettingsData>)
{
    return executeServerAction(settings, kUpdateScheduleSettingsData, async (data, props) => {
        await requireAuthentication(props.authenticationContext);

        const updates: Record<string, string | boolean | undefined> = {};
        if (data.date !== undefined)
            updates['user-admin-schedule-date'] = data.date;
        if (data.expandSections !== undefined)
            updates['user-admin-schedule-expand-sections'] = data.expandSections;
        if (data.inclusiveShifts !== undefined)
            updates['user-admin-schedule-inclusive-shifts'] = data.inclusiveShifts;
        if (data.muteNotifications !== undefined)
            updates['user-admin-schedule-mute-notifications'] = data.muteNotifications;

        if (Object.keys(updates).length > 0)
            await writeUserSettings(props.user.id, updates as any);

        return { success: true };
    });
}

/**
 * Valid options for the number of hours volunteers are willing to work, with the range of hours
 * that roughly maps to those indicated values.
 */
const kServiceHoursOptions: { [k in z.infer<typeof kServiceHoursProperty>]: [ number, number ] } = {
    '12': [ 8, 12 ],
    '16': [ 12, 16 ],
    '20': [ 16, 20 ],
    '24': [ 20, 40 ],
} as const;

/**
 * Type that describes the contents of a schedule as it will be consumed by the client.
 */
export interface GetScheduleResult {
    /**
     * Minimum time that should be displayed on the timeline.
     */
    min: string;

    /**
     * Maximum time that should be displayed on the timeline.
     */
    max: string;

    /**
     * Markers that should be added to the schedule. These are used to indicate when individual
     * volunteers are not available, or when shifts should be avoided.
     */
    markers: {
        /**
         * Unique ID of the marker.
         */
        id: string;

        /**
         * Date and time at which the marker should start.
         */
        start: string;

        /**
         * Date and time at which the marker should end.
         */
        end: string;

        /**
         * Unique ID of the volunteer for whom this marker has been created.
         */
        resource: number | number[];

        /**
         * Type of marker that should be added to the schedule.
         */
        type: 'avoid' | 'unavailable' | 'highlight-demand' | 'highlight-timeslot';
    }[];

    /**
     * Metadata specific to this event, but not per se to the schedule that's being displayed.
     */
    metadata: {
        /**
         * Recent shifts (included in `shifts`) that the signed in volunteer recently touched.
         */
        recent: number[];

        /**
         * Shifts that exist for the event, across teams.
         */
        shifts: {
            /**
             * Unique ID of the shift as it exists in the database.
             */
            id: number;

            /**
             * Label of the shift, as it should be presented.
             */
            label: string;

            /**
             * Number of minutes requested for this shift.
             */
            demandInMinutes: number;

            /**
             * Colour in which the shift should be displayed on the schedule.
             */
            color: string;

            /**
             * Whether the shift is part of the local team, or of one of the partnering teams.
             * @deprecated
             */
            localTeam: boolean;

            /**
             * Number of minutes currently scheduled for this shift.
             */
            scheduledInMinutes: number;

            /**
             * Status of the shift, i.e. has everything been scheduled already?
             */
            status?: 'error' | 'warning' | 'complete';

            /**
             * URL-safe slug of the team who owns this particular shift.
             */
            team: string;

            /**
             * Optional warning that should be displayed in the shift listing.
             */
            warning?: string;
        }[];

        /**
         * Teams for which shifts may appear on the schedule. Record keyed by the team's slug, and
         * valued with the team's name and colour.
         */
        teams: Record<string, {
            /**
             * Colour of the team, to enable the volunteering lead to quick scan.
             */
            color: string;

            /**
             * Label of the team, should be crisp (prefer "Crew" over "Volunteering Crew").
             */
            label: string;
        }>;

        /**
         * Whether open shifts are enabled in the schedule portal.
         */
        openShiftsEnabled: boolean;
    };

    /**
     * The resources that should be shown on the schedule. Resources are volunteers, grouped by the
     * role that they have been assigned to, and then shown in alphabetical order.
     */
    resources: {
        /**
         * Unique ID of the role that has been assigned to a volunteer.
         */
        id: string;

        /**
         * Name of the role as it should be presented.
         */
        name: string;

        /**
         * Volunteers who are part of this role, in alphabetical order.
         */
        children: {
            /**
             * Unique ID that represents the volunteer as they exist in the database.
             */
            id: number;

            /**
             * Name of the volunteer, as they should be referred to.
             */
            name: string;

            /**
             * Whether this is the first time that the resource helps us out.
             */
            new: boolean;

            /**
             * The volunteer's preferred number of hours as an array of minimum and maximum.
             */
            preferredHours?: [ number, number ];

            /**
             * Whether overlapping shifts are allowed on this resource row.
             */
            eventOverlap?: boolean;

            /**
             * Reminder delivery channel the volunteer opted into, when enabled.
             */
            reminderChannel?: ReminderDeliveryChannel;

            /**
             * Number of unnotified net shift changes for this volunteer.
             */
            unnotifiedChanges?: number;

            /**
             * Whether shift change indicators are muted for this volunteer for this event.
             */
            notificationsMuted?: boolean;
        }[];

        /**
         * Whether the row should be collapsed by default.
         */
        collapsed: boolean;
    }[];

    /**
     * The shifts that have been scheduled on the timeline. Each must carry a moment at which they
     * start and end, a title and a colour.
     */
    shifts: {
        /**
         * Unique ID of the scheduled shift as it exists in the database.
         */
        id: number;

        /**
         * Unique ID of the defined shift as it exists in the database.
         */
        shiftId?: number;

        /**
         * Date and time at which the shift starts.
         */
        start: string;

        /**
         * Date and time at which the shift ends.
         */
        end: string;

        /**
         * Title of the shift, as it should be presented.
         */
        title: string;

        /**
         * Optional tooltip overriding the default timeline tooltip.
         */
        tooltip?: string;

        /**
         * Colour in which the shift should be displayed on the schedule.
         */
        color: string;

        /**
         * Unique ID of the volunteer for whom this shift exists.
         */
        resource: number;

        /**
         * When set, time scheduled for this shift will not count towards total contribution.
         */
        noContribution?: true;

        /**
         * Whether the shift is marked as available for volunteers to claim.
         */
        available?: boolean;

        /**
         * Whether the assigned volunteer has requested to offer this shift.
         */
        offerRequested?: boolean;
    }[];

    /**
     * Timezone in which the event will be taking place.
     */
    timezone: string;
}

/**
 * Input that should be given in order to determine the date range.
 */
type DateRangeInput = {
    date?: Temporal.PlainDate;
    event: {
        startTime: Temporal.ZonedDateTime;
        endTime: Temporal.ZonedDateTime;
        timeZone: string;
    };
    settings: {
        'schedule-day-view-start-time'?: string;
        'schedule-day-view-end-time'?: string;
    };
};

/**
 * Determines the date range for the schedule view. This is dependent on the dates during which the
 * event will be taking place, and whether the schedule for an individual day has been requested.
 */
function determineDateRange(input: DateRangeInput) {
    if (!!input.date) {
        const startOfDay = input.date.toZonedDateTime({
            timeZone: input.event.timeZone,
            plainTime: '00:00:00',
        });

        const startTime = validateTime(input.settings['schedule-day-view-start-time'], '08:00');
        const endTime = validateTime(input.settings['schedule-day-view-end-time'], '27:30');

        const [ startHours, startMinutes ] = startTime.split(':').map(v => parseInt(v, 10));
        const [ endHours, endMinutes ] = endTime.split(':').map(v => parseInt(v, 10));

        return {
            min: startOfDay.add({ hours: startHours, minutes: startMinutes }),
            max: startOfDay.add({ hours: endHours, minutes: endMinutes }),
        };
    }

    const min = input.event.startTime
        .withTimeZone(input.event.timeZone)
        .toPlainDate()
        .toZonedDateTime({
            timeZone: input.event.timeZone,
            plainTime: '07:00:00',
        });

    const max = input.event.endTime
        .withTimeZone(input.event.timeZone)
        .toPlainDate()
        .add({ days: 1 })
        .toZonedDateTime({
            timeZone: input.event.timeZone,
            plainTime: '00:00:00',
        });

    return { min, max };
}

/**
 * Merges duplicated markers contained within the `input` into a markers shared across multiple
 * resources. This is a performance optimisation to reduce the number of entities: for example, in
 * the 2024 Crew team this reduces the number of markers from 287 to 50 (-82.6%).
 */
function mergeDuplicateMarkers(input: GetScheduleResult['markers']) {
    const output: GetScheduleResult['markers'] = [ /* none yet */ ];
    const markerIndices: Map<string, number> = new Map;

    function getKeyForMarker(marker: GetScheduleResult['markers'][number]): string {
        return `${marker.type}-${marker.start}-${marker.end}`;
    }

    for (const marker of input) {
        const markerKey = getKeyForMarker(marker);
        const markerIndex = markerIndices.get(markerKey);

        if (markerIndex !== undefined) {
            if (!Array.isArray(output[markerIndex].resource))
                output[markerIndex].resource = [ output[markerIndex].resource ];

            output[markerIndex].resource.push(marker.resource as number);

        } else {
            markerIndices.set(markerKey, output.length);
            output.push(marker);
        }
    }

    return output;
}

/**
 * Zod schema describing optional filters when retrieving the schedule.
 */
const kGetScheduleData = z.object({
    /**
     * Optional date on which the schedule should focus, if any. Defaults to the entire event when
     * omitted.
     */
    date: kTemporalPlainDate.optional(),

    /**
     * Optional comma-separated list of shift IDs that should be highlighted.
     */
    highlights: z.string().optional(),
});

/**
 * Server Action that allows leaders to retrieve the schedule's current state. Optimised for being
 * called at a preconfigured interval, to avoid collisions between mutations.
 */
export async function getSchedule(
    eventSlug: string, teamSlug: string, options?: z.input<typeof kGetScheduleData>)
{
    return executeServerAction(options ?? {}, kGetScheduleData, async (data, props) => {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'read',
            });

        const settings = await readSettings([
            'schedule-day-view-start-time',
            'schedule-day-view-end-time',
            'schedule-enable-open-shifts',
            'schedule-event-view-start-hours',
            'schedule-event-view-end-hours',
            'schedule-recent-shift-count',
        ]);

        const openShiftsEnabled = settings['schedule-enable-open-shifts'] ?? false;
        const { min, max } = determineDateRange({ date: data.date, event, settings });

        const schedule: GetScheduleResult = {
            min: min.toString({ timeZoneName: 'never' }),
            max: max.toString({ timeZoneName: 'never' }),
            markers: [],
            metadata: {
                openShiftsEnabled,
                recent: [ /* empty */ ],
                shifts: [ /* empty */ ],
                teams: { /* empty */ },
            },
            resources: [],
            shifts: [],
            timezone: event.timeZone,
        };

        // -----------------------------------------------------------------------------------------
        // Retrieve information about the volunteers.
        // -----------------------------------------------------------------------------------------

        const festivalId = event.integrations?.anPlanFestivalId;

        const users: number[] = [];
        const timeslots = await getTimeslots(festivalId);

        const availabilityPreferencesJoin = tUsersEventsPreferencesAvailability.forUseInLeftJoin();
        const usersEventsJoin = tUsersEvents.forUseInLeftJoinAs('oej');

        const firstTimeVolunteers = new Set(await db.selectFrom(tUsersEvents)
            .leftJoin(usersEventsJoin)
                .on(usersEventsJoin.userId.equals(tUsersEvents.userId)
                    .and(usersEventsJoin.eventId.notEquals(tUsersEvents.eventId))
                    .and(usersEventsJoin.teamId.equals(tUsersEvents.teamId))
                    .and(usersEventsJoin.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .where(tUsersEvents.eventId.equals(event.id)
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted))
                .and(usersEventsJoin.eventId.isNull()))
            .selectOneColumn(tUsersEvents.userId)
            .executeSelectMany());

        const resources = await db.selectFrom(tUsersEvents)
            .innerJoin(tRoles)
                .on(tRoles.roleId.equals(tUsersEvents.roleId))
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tUsersEvents.userId))
            .leftJoin(availabilityPreferencesJoin)
                .on(availabilityPreferencesJoin.userId.equals(tUsersEvents.userId)
                    .and(availabilityPreferencesJoin.eventId.equals(tUsersEvents.eventId))
                    .and(availabilityPreferencesJoin.teamId.equals(tUsersEvents.teamId))
                    .and(availabilityPreferencesJoin.preferenceVersionIsLatest.equals(true)))
            .where(tUsersEvents.eventId.equals(event.id)
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .select({
                id: tRoles.roleId,
                name: tRoles.roleName,

                children: db.aggregateAsArray({
                    id: tUsers.userId,
                    name: tUsers.name,
                    hours: availabilityPreferencesJoin.availabilityHours,
                    availabilityExceptions: availabilityPreferencesJoin.availabilityExceptions,
                    availabilityTimeslots: availabilityPreferencesJoin.availabilityTimeslots,
                    preferenceTimingStart: availabilityPreferencesJoin.availabilityTimingStart,
                    preferenceTimingEnd: availabilityPreferencesJoin.availabilityTimingEnd,
                    scheduleNotified: tUsersEvents.scheduleNotified,
                    scheduleNotificationsMuted: tUsersEvents.scheduleNotificationsMuted,
                }),

                collapsed: tRoles.roleScheduleCollapse,
            })
            .groupBy(tRoles.roleId)
            .orderBy(tRoles.roleOrder, 'asc')
            .executeSelectMany();

        const humanResources: number[] = [ /* none yet */ ];
        const volunteerMeta = new Map<number, {
            scheduleNotified?: Temporal.ZonedDateTime;
            muted: boolean;
        }>();

        for (const roleResource of resources) {
            const roleId = `role/${roleResource.id}`;

            const children: GetScheduleResult['resources'][number]['children'] = [];
            for (const humanResource of roleResource.children) {
                const { avoid, unavailable } = determineAvailability({
                    event: {
                        startTime: event.startTime,
                        endTime: event.endTime,
                        timezone: event.timeZone,
                    },
                    settings,
                    timeslots,
                    volunteer: humanResource,
                });

                let volunteerMarkerId = 0;
                for (const { start, end } of avoid) {
                    schedule.markers.push({
                        id: `${humanResource.id}/m/a/${++volunteerMarkerId}`,
                        start: start.toString({ timeZoneName: 'never' }),
                        end: end.toString({ timeZoneName: 'never' }),
                        resource: humanResource.id,
                        type: 'avoid',
                    });
                }

                for (const { start, end } of unavailable) {
                    schedule.markers.push({
                        id: `${humanResource.id}/m/u/${++volunteerMarkerId}`,
                        start: start.toString({ timeZoneName: 'never' }),
                        end: end.toString({ timeZoneName: 'never' }),
                        resource: humanResource.id,
                        type: 'unavailable',
                    });
                }

                // TODO: Compute warnings

                humanResources.push(humanResource.id);
                volunteerMeta.set(humanResource.id, {
                    scheduleNotified: humanResource.scheduleNotified,
                    muted: !!humanResource.scheduleNotificationsMuted,
                });

                let preferredHours: [ number, number ] | undefined;
                if (typeof humanResource.hours === 'number') {
                    const preferredHoursStr =
                        `${humanResource.hours}` as keyof typeof kServiceHoursOptions;

                    if (preferredHoursStr in kServiceHoursOptions)
                        preferredHours = kServiceHoursOptions[preferredHoursStr];
                }

                children.push({
                    id: humanResource.id,
                    name: humanResource.name,
                    ['new']: firstTimeVolunteers.has(humanResource.id),
                    preferredHours,
                });

                users.push(humanResource.id);
            }

            children.sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));

            schedule.resources.push({
                id: roleId,
                name: roleResource.name,
                children: children,
                collapsed: !!roleResource.collapsed,
            });
        }

        await attachNotificationMetadata({
            event,
            humanResources,
            resources: schedule.resources,
            volunteerMeta,
        });

        schedule.markers = mergeDuplicateMarkers(schedule.markers);

        if (!!data.highlights) {
            const highlights =
                data.highlights.split(',').map(v => parseInt(v, 10)).filter(Boolean);
            const highlightedShifts = await getTimeslotsForShifts(highlights);

            await writeUserSetting(
                user.id, 'user-admin-schedule-highlight-shifts', highlights.join(','));

            for (const { id, demand, timeslots } of highlightedShifts) {
                if (!!demand) {
                    let demandIndex = 0;
                    for (const { start, end } of demand) {
                        schedule.markers.push({
                            id: `highlights/${id}/d/${demandIndex++}`,
                            start: start,
                            end: end,
                            resource: humanResources,
                            type: 'highlight-demand',
                        });
                    }
                }

                if (!!timeslots && timeslots.length > 0) {
                    let timeslotIndex = 0;
                    for (const { start, end } of timeslots) {
                        schedule.markers.push({
                            id: `highlights/${id}/t/${timeslotIndex++}`,
                            start: start.toString({ timeZoneName: 'never' }),
                            end: end.toString({ timeZoneName: 'never' }),
                            resource: humanResources,
                            type: 'highlight-timeslot',
                        });
                    }
                }
            }
        } else {
            await writeUserSetting(
                user.id, 'user-admin-schedule-highlight-shifts', undefined);
        }

        // -----------------------------------------------------------------------------------------
        // Retrieve information about the assigned shifts.
        // -----------------------------------------------------------------------------------------

        const shifts = await getShiftsForEvent(event.id, festivalId ?? 0);
        const shiftsMap = new Map(shifts.map(shift => [ shift.id, shift ]));

        await appendScheduledShifts(schedule, {
            eventId: event.id,
            max,
            min,
            openShiftsEnabled,
            shifts,
            shiftsMap,
            teamId: team.id,
            users,
        });

        // -----------------------------------------------------------------------------------------
        // Include information about the `shifts` that exist for this festival
        // -----------------------------------------------------------------------------------------

        const recentShifts = await db.selectDistinctFrom(tSchedule)
            .where(tSchedule.eventId.equals(event.id)
                .and(tSchedule.shiftId.isNotNull())
                .and(tSchedule.scheduleUpdatedBy.equals(user.id)))
            .selectOneColumn(tSchedule.shiftId)
            .orderBy(tSchedule.scheduleUpdated, 'desc')
            .limit(settings['schedule-recent-shift-count'] ?? 4)
            .executeSelectMany();

        for (const shiftId of recentShifts) {
            if (shiftsMap.has(shiftId!))
                schedule.metadata.recent.push(shiftId!);
        }

        for (const shift of shifts) {
            if (!schedule.metadata.teams.hasOwnProperty(shift.team.slug)) {
                schedule.metadata.teams[shift.team.slug] = {
                    color: shift.team.color,
                    label: shift.team.name,
                };
            }

            schedule.metadata.shifts.push({
                id: shift.id,
                label: shift.name,
                color: shift.colour,
                demandInMinutes: shift.demandInMinutes,
                localTeam: shift.team.id === team.id,
                scheduledInMinutes: shift.scheduledInMinutes,
                status:
                    shift.scheduledInMinutes === 0
                        ? 'error'
                        : !!shift.warning ? 'warning' : 'complete',
                team: shift.team.slug,
                warning: shift.warning,
            });
        }

        schedule.metadata.shifts.sort((lhs, rhs) => lhs.label.localeCompare(rhs.label));

        // -----------------------------------------------------------------------------------------

        return {
            success: true,
            schedule,
        };
    });
}

// -------------------------------------------------------------------------------------------------
// Internal helpers
// -------------------------------------------------------------------------------------------------

/**
 * Zod type definition for the `shift_demand` column value stored in the `shifts` table.
 */
const kShiftDemand = z.array(z.object({
    start: z.string().datetime({ offset: true }),
    end: z.string().datetime({ offset: true }),
    volunteers: z.number().min(1),
}));

/**
 * Fetches the timeslots for the event identified by `festivalId` from the database.
 */
async function getTimeslots(festivalId?: number) {
    const timeslotData = await db.selectFrom(tActivities)
        .innerJoin(tActivitiesTimeslots)
            .on(tActivitiesTimeslots.activityId.equals(tActivities.activityId))
        .where(tActivities.activityFestivalId.equals(festivalId ?? 0)
            .and(tActivities.activityDeleted.isNull())
            .and(tActivitiesTimeslots.timeslotDeleted.isNull()))
        .select({
            id: tActivitiesTimeslots.timeslotId,
            start: tActivitiesTimeslots.timeslotStartTime,
            end: tActivitiesTimeslots.timeslotEndTime,
        })
        .executeSelectMany();

    return new Map(timeslotData.map(
        timeslot => [ timeslot.id, { start: timeslot.start, end: timeslot.end } ]));
}

/**
 * Fetches the timeslots for the given `shiftIds` from the database.
 */
async function getTimeslotsForShifts(shiftIds: number[]) {
    const activitiesJoin = tActivities.forUseInLeftJoin();
    const activitiesTimeslotsJoin = tActivitiesTimeslots.forUseInLeftJoin();

    const shifts = await db.selectFrom(tShifts)
        .leftJoin(activitiesJoin)
            .on(activitiesJoin.activityId.equals(tShifts.shiftActivityId))
        .leftJoin(activitiesTimeslotsJoin)
            .on(activitiesTimeslotsJoin.activityId.equals(activitiesJoin.activityId))
        .where(tShifts.shiftId.in(shiftIds)
            .and(tShifts.shiftDeleted.isNull()))
        .select({
            id: tShifts.shiftId,
            demand: tShifts.shiftDemand,
            timeslots: db.aggregateAsArray({
                start: activitiesTimeslotsJoin.timeslotStartTime,
                end: activitiesTimeslotsJoin.timeslotEndTime,
            }),
        })
        .groupBy(tShifts.shiftId, tShifts.shiftActivityId)
        .executeSelectMany();

    return shifts.map(shift => {
        let demand;
        if (!!shift.demand) {
            try {
                const demandObj = JSON.parse(shift.demand);
                const demandParsed = kShiftDemand.safeParse(demandObj);

                if (demandParsed.success)
                    demand = demandParsed.data;

            } catch (error: any) {
                console.warn('Unable to parse shift demand:', shift.demand, error);
            }
        }

        return {
            ...shift,
            demand,
        };
    });
}

/**
 * Determines whether the given `shift` is valid to schedule for the given `volunteer`. This
 * considers both their existing shifts and their (un)availability, in relation to the event.
 */
async function isValidShift(
    event: CachedEvent,
    volunteer: {
        id: number;
        availabilityExceptions?: string;
        availabilityTimeslots?: string;
    },
    shift: { start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime },
    ignoreShift?: number): Promise<boolean>
{
    const timeslots = await getTimeslots(event.integrations?.anPlanFestivalId);
    const settings = await readSettings([
        'schedule-day-view-start-time',
        'schedule-event-view-start-hours',
        'schedule-event-view-end-hours',
    ]);

    // biome-ignore lint/correctness/noUnusedVariables: not implemented yet
    const availability = determineAvailability({
        event: {
            startTime: event.startTime,
            endTime: event.endTime,
            timezone: event.timeZone,
        },
        settings,
        timeslots,
        volunteer: {
            availabilityExceptions: volunteer.availabilityExceptions,
            availabilityTimeslots: volunteer.availabilityTimeslots,
            // deliberately do not carry over the timing preferences, as that would block shifts
            // from being assigned there -- they are preferences, not rules
        },
    });

    // TODO: Process `availability.unavailable` - this isn't currently working

    const conflictingShiftIds = await db.selectFrom(tSchedule)
        .where(tSchedule.userId.equals(volunteer.id)
            .and(tSchedule.eventId.equals(event.id))
            .and(tSchedule.scheduleTimeStart.lessThan(shift.end))
            .and(tSchedule.scheduleTimeEnd.greaterThan(shift.start))
            .and(tSchedule.scheduleDeleted.isNull()))
        .selectOneColumn(tSchedule.scheduleId)
        .executeSelectMany();

    if (!conflictingShiftIds.length)
        return true;  // no conflicting shifts were found

    if (conflictingShiftIds.length === 1 && conflictingShiftIds[0] === ignoreShift)
        return true;  // the only conflicting shift is the one we ignore

    return false;  // one or more actually conflicting shifts were found
}

/**
 * Populates `schedule.resources` (when open shifts are enabled) and `schedule.shifts` for the
 * given team and time window.
 */
async function appendScheduledShifts(
    schedule: GetScheduleResult,
    params: {
        eventId: number;
        max: Temporal.ZonedDateTime;
        min: Temporal.ZonedDateTime;
        openShiftsEnabled: boolean;
        shifts: Awaited<ReturnType<typeof getShiftsForEvent>>;
        shiftsMap: Map<number, Awaited<ReturnType<typeof getShiftsForEvent>>[number]>;
        teamId: number;
        users: number[];
    }): Promise<void>
{
    const { eventId, max, min, openShiftsEnabled, shifts, shiftsMap, teamId, users } = params;
    const teamShiftIds = shifts
        .filter(shift => shift.team.id === teamId)
        .map(shift => shift.id);

    if (openShiftsEnabled) {
        schedule.resources.push({
            id: 'open-shifts',
            name: 'Open shifts',
            collapsed: false,
            children: [
                {
                    id: kOpenShiftsResourceId,
                    name: 'Unassigned',
                    new: false,
                    eventOverlap: true,
                },
            ],
        });
    }

    const scheduledShifts = await db.selectFrom(tSchedule)
        .where(tSchedule.eventId.equals(eventId)
            .and(tSchedule.scheduleDeleted.isNull())
            .and(openShiftsEnabled
                ? tSchedule.userId.in(users).or(
                    tSchedule.userId.isNull().and(
                        tSchedule.shiftId.isNull().or(
                            tSchedule.shiftId.inIfValue(teamShiftIds))))
                : tSchedule.userId.in(users))
            .and(tSchedule.scheduleTimeEnd.greaterOrEqual(min))
            .and(tSchedule.scheduleTimeStart.lessOrEqual(max)))
        .select({
            id: tSchedule.scheduleId,
            start: tSchedule.scheduleTimeStart,
            end: tSchedule.scheduleTimeEnd,
            resource: tSchedule.userId,
            shiftId: tSchedule.shiftId,
            available: tSchedule.scheduleAvailable,
            offerRequested: tSchedule.scheduleOfferRequested,
        })
        .executeSelectMany();

    for (const scheduledShift of scheduledShifts) {
        const shift = scheduledShift.shiftId
            ? shiftsMap.get(scheduledShift.shiftId)
            : {
                name: 'Unscheduled',
                colour: '#760707',
                categoryContributionCounts: false,
            };

        if (!shift)
            continue;  // the |scheduledShift| is not associated with a valid shift

        const isAvailable = !!scheduledShift.available;
        const isAssigned = scheduledShift.resource !== undefined;
        const isOfferRequested = !!scheduledShift.offerRequested && !isAvailable && isAssigned;

        let tooltip: string | undefined;
        if (isAvailable && isAssigned)
            tooltip = `${shift.name} (up for grabs)`;
        else if (isOfferRequested)
            tooltip = `${shift.name} (offer requested)`;

        schedule.shifts.push({
            id: scheduledShift.id,
            shiftId: scheduledShift.shiftId,
            start: scheduledShift.start.toString({ timeZoneName: 'never' }),
            end: scheduledShift.end.toString({ timeZoneName: 'never' }),
            title: shift.name,
            tooltip,
            color: shift.colour,
            resource: scheduledShift.resource ?? kOpenShiftsResourceId,
            available: isAvailable || undefined,
            offerRequested: isOfferRequested || undefined,
            noContribution: shift.categoryContributionCounts ? undefined : true,
        });
    }
}

/**
 * Enriches volunteer schedule resources with reminder channel preferences and unnotified net
 * shift change counts since `max(scheduleNotified, eventStartMidnight)`.
 */
async function attachNotificationMetadata(params: {
    event: CachedEvent;
    humanResources: number[];
    resources: GetScheduleResult['resources'];
    volunteerMeta: ReadonlyMap<number, { scheduleNotified?: Temporal.ZonedDateTime; muted: boolean }>;
}): Promise<void> {
    if (!params.humanResources.length)
        return;

    const differ = new ScheduleChangeDiffer(params.event.startTime, params.event.timeZone);
    const [ reminderChannels, inputs ] = await Promise.all([
        loadVolunteerReminderChannels(params.humanResources),
        loadScheduleChangeInputs(params.event.id, differ.eventStartMidnight),
    ]);

    for (const group of params.resources) {
        for (const child of group.children) {
            const meta = params.volunteerMeta.get(child.id);
            if (!meta)
                continue;

            child.reminderChannel = reminderChannels.get(child.id);
            child.notificationsMuted = meta.muted || undefined;

            if (meta.muted || !inputs.logs.length)
                continue;

            const watermark = differ.getEffectiveWatermark(meta.scheduleNotified);
            const changes = differ.computeVolunteerChanges(
                child.id, watermark, inputs.logs, inputs.currentByScheduleId);

            if (changes.length > 0)
                child.unnotifiedChanges = changes.length;
        }
    }
}
