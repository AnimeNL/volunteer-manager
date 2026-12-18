// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import type { ReminderTargetType } from '@lib/database';
import { parseReminderChannel } from '@lib/reminders/ReminderChannels';
import db, {
    tActivities, tActivitiesLocations, tActivitiesTimeslots, tEvents, tSchedule, tShifts, tUsers,
    tUsersEventsFavourites, tUsersSettings,
} from '@lib/database';

import { kReminderTargetType } from '@lib/database';

/**
 * Active or upcoming event considered by the reminder sweeper.
 */
export interface ReminderEvent {
    eventId: number;
    festivalId?: number;
    name: string;
    slug: string;
    timeZone: string;
    startTime: Temporal.ZonedDateTime;
    endTime: Temporal.ZonedDateTime;
}

/**
 * Volunteer who has opted in to receive schedule reminders.
 */
export interface OptedInVolunteer {
    userId: number;
    shortName: string;
    emailAddress?: string;
    phoneNumber?: string;
    channel: ReminderDeliveryChannel;
}

/**
 * Candidate reminder ready for deduplication and delivery.
 */
export interface UpcomingReminder {
    eventId: number;
    eventName: string;
    eventSlug: string;
    eventTimeZone: string;
    userId: number;
    shortName: string;
    emailAddress?: string;
    phoneNumber?: string;
    channel: ReminderDeliveryChannel;
    targetType: ReminderTargetType;
    targetId: number;
    targetStartTime: Temporal.ZonedDateTime;
    title: string;
    location?: string;
}

/**
 * Number of hours before `eventStartTime` that an event is considered active by the reminder
 * sweeper, ensuring pre-event setup shifts are covered.
 */
export const kReminderPreEventMarginHours = 24;

/**
 * Loads all events that have not yet ended, split into events currently overlapping
 * `[now, windowEnd]` (plus `kReminderPreEventMarginHours` before start) and the earliest future
 * event start time.
 */
export async function loadActiveAndUpcomingEvents(
    now: Temporal.ZonedDateTime,
    windowEnd: Temporal.ZonedDateTime): Promise<{
        activeEvents: ReminderEvent[];
        nextEventStartTime?: Temporal.ZonedDateTime;
    }>
{
    const events = await db.selectFrom(tEvents)
        .where(tEvents.eventEndTime.greaterOrEqual(now))
        .select({
            eventId: tEvents.eventId,
            festivalId: tEvents.eventFestivalId,
            name: tEvents.eventShortName,
            slug: tEvents.eventSlug,
            timeZone: tEvents.eventTimezone,
            startTime: tEvents.eventStartTime,
            endTime: tEvents.eventEndTime,
        })
        .orderBy(tEvents.eventStartTime, 'asc')
        .executeSelectMany();

    const activeCutoffMs = windowEnd.add({ hours: kReminderPreEventMarginHours }).epochMilliseconds;
    const activeEvents: ReminderEvent[] = [];
    let nextEventStartTime: Temporal.ZonedDateTime | undefined;

    for (const event of events) {
        if (event.startTime.epochMilliseconds <= activeCutoffMs) {
            activeEvents.push({
                ...event,
                festivalId: event.festivalId ?? undefined,
            });
        } else if (!nextEventStartTime) {
            nextEventStartTime = event.startTime;
        }
    }

    return { activeEvents, nextEventStartTime };
}

/**
 * Loads all volunteers who currently have `'user-schedule-reminder-channel'` set to an enabled
 * channel (`'email'`, `'sms'`, or `'whatsapp'`) in `tUsersSettings`. When `onlyDryRunParticipants`
 * is set, only accounts with `'user-schedule-dry-run-participant'` enabled are returned.
 */
export async function loadOptedInVolunteers(
    enabledChannels?: ReadonlySet<ReminderDeliveryChannel>,
    options?: { onlyDryRunParticipants?: boolean }): Promise<Map<number, OptedInVolunteer>>
{
    let allowedUserIds: number[] | undefined;
    if (options?.onlyDryRunParticipants) {
        allowedUserIds = await db.selectFrom(tUsersSettings)
            .where(tUsersSettings.settingName.equals('user-schedule-dry-run-participant')
                .and(tUsersSettings.settingValue.equals('true')))
            .selectOneColumn(tUsersSettings.userId)
            .executeSelectMany();

        if (!allowedUserIds.length)
            return new Map();
    }

    const rows = await db.selectFrom(tUsersSettings)
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tUsersSettings.userId))
        .where(tUsersSettings.settingName.equals('user-schedule-reminder-channel')
            .and(tUsersSettings.settingValue.isNotNull())
            .and(tUsersSettings.userId.inIfValue(allowedUserIds)))
        .select({
            userId: tUsers.userId,
            shortName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            emailAddress: tUsers.username,
            phoneNumber: tUsers.phoneNumber,
            rawValue: tUsersSettings.settingValue,
        })
        .executeSelectMany();

    const optedIn = new Map<number, OptedInVolunteer>();
    for (const row of rows) {
        const channel = parseReminderChannel(row.rawValue);
        if (!channel)
            continue;

        if (enabledChannels && !enabledChannels.has(channel))
            continue;

        optedIn.set(row.userId, {
            userId: row.userId,
            shortName: row.shortName,
            emailAddress: row.emailAddress ?? undefined,
            phoneNumber: row.phoneNumber ?? undefined,
            channel,
        });
    }

    return optedIn;
}

/**
 * Loads upcoming shifts (and optionally favourited program timeslots) starting within
 * `[windowStart, windowEnd]` for opted-in volunteers in `event`.
 */
export async function loadUpcomingRemindersForEvent(
    event: ReminderEvent,
    optedIn: ReadonlyMap<number, OptedInVolunteer>,
    windowStart: Temporal.ZonedDateTime,
    windowEnd: Temporal.ZonedDateTime,
    includeFavourites: boolean): Promise<UpcomingReminder[]>
{
    if (!optedIn.size)
        return [];

    const userIds = [ ...optedIn.keys() ];

    const shiftLocationsJoin = tActivitiesLocations.forUseInLeftJoin();
    const shiftRowsPromise = db.selectFrom(tSchedule)
        .innerJoin(tShifts)
            .on(tShifts.shiftId.equals(tSchedule.shiftId)
                .and(tShifts.shiftDeleted.isNull()))
        .leftJoin(shiftLocationsJoin)
            .on(shiftLocationsJoin.locationId.equals(tShifts.shiftLocationId)
                .and(shiftLocationsJoin.locationDeleted.isNull()))
        .where(tSchedule.eventId.equals(event.eventId)
            .and(tSchedule.userId.in(userIds))
            .and(tSchedule.scheduleDeleted.isNull())
            .and(tSchedule.scheduleTimeStart.greaterOrEqual(windowStart))
            .and(tSchedule.scheduleTimeStart.lessOrEqual(windowEnd)))
        .select({
            scheduleId: tSchedule.scheduleId,
            userId: tSchedule.userId,
            startTime: tSchedule.scheduleTimeStart,
            shiftName: tShifts.shiftName,
            activityId: tShifts.shiftActivityId,
            locationName: shiftLocationsJoin.locationDisplayName.valueWhenNull(
                shiftLocationsJoin.locationName),
        })
        .executeSelectMany();

    const favouriteLocationsJoin = tActivitiesLocations.forUseInLeftJoin();
    const favouriteRowsPromise = includeFavourites && event.festivalId !== undefined
        ? db.selectFrom(tUsersEventsFavourites)
            .innerJoin(tActivities)
                .on(tActivities.activityId.equals(tUsersEventsFavourites.activityId)
                    .and(tActivities.activityFestivalId.equals(event.festivalId))
                    .and(tActivities.activityDeleted.isNull()))
            .innerJoin(tActivitiesTimeslots)
                .on(tActivitiesTimeslots.activityId.equals(tActivities.activityId)
                    .and(tActivitiesTimeslots.timeslotDeleted.isNull()))
            .leftJoin(favouriteLocationsJoin)
                .on(favouriteLocationsJoin.locationId.equals(
                    tActivitiesTimeslots.timeslotLocationId)
                    .and(favouriteLocationsJoin.locationDeleted.isNull()))
            .where(tUsersEventsFavourites.eventId.equals(event.eventId)
                .and(tUsersEventsFavourites.userId.in(userIds))
                .and(tActivitiesTimeslots.timeslotStartTime.greaterOrEqual(windowStart))
                .and(tActivitiesTimeslots.timeslotStartTime.lessOrEqual(windowEnd)))
            .select({
                activityId: tActivities.activityId,
                timeslotId: tActivitiesTimeslots.timeslotId,
                userId: tUsersEventsFavourites.userId,
                startTime: tActivitiesTimeslots.timeslotStartTime,
                title: tActivities.activityTitle,
                locationName: favouriteLocationsJoin.locationDisplayName.valueWhenNull(
                    favouriteLocationsJoin.locationName),
            })
            .executeSelectMany()
        : Promise.resolve([]);

    const [ shiftRows, favouriteRows ] = await Promise.all([
        shiftRowsPromise,
        favouriteRowsPromise,
    ]);

    const reminders: UpcomingReminder[] = [];
    const shiftActivityKeys = new Set<string>();

    for (const row of shiftRows) {
        if (row.userId === undefined)
            continue;

        const volunteer = optedIn.get(row.userId);
        if (!volunteer)
            continue;

        if (row.activityId !== undefined && row.activityId !== null)
            shiftActivityKeys.add(`${row.userId}:${row.activityId}:${row.startTime.epochMilliseconds}`);

        reminders.push({
            eventId: event.eventId,
            eventName: event.name,
            eventSlug: event.slug,
            eventTimeZone: event.timeZone,
            userId: volunteer.userId,
            shortName: volunteer.shortName,
            emailAddress: volunteer.emailAddress,
            phoneNumber: volunteer.phoneNumber,
            channel: volunteer.channel,
            targetType: kReminderTargetType.Shift,
            targetId: row.scheduleId,
            targetStartTime: row.startTime,
            title: row.shiftName,
            location: row.locationName ?? undefined,
        });
    }

    for (const row of favouriteRows) {
        const volunteer = optedIn.get(row.userId);
        if (!volunteer)
            continue;

        // Avoid double-reminding when the volunteer already has a shift on this exact activity.
        if (shiftActivityKeys.has(`${row.userId}:${row.activityId}:${row.startTime.epochMilliseconds}`))
            continue;

        reminders.push({
            eventId: event.eventId,
            eventName: event.name,
            eventSlug: event.slug,
            eventTimeZone: event.timeZone,
            userId: volunteer.userId,
            shortName: volunteer.shortName,
            emailAddress: volunteer.emailAddress,
            phoneNumber: volunteer.phoneNumber,
            channel: volunteer.channel,
            targetType: kReminderTargetType.Favourite,
            targetId: row.timeslotId,
            targetStartTime: row.startTime,
            title: row.title,
            location: row.locationName ?? undefined,
        });
    }

    return reminders;
}
