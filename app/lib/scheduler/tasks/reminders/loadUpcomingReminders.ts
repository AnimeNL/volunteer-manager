// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventShift, EventShiftAssignment, EventState } from '@lib/event';
import type { OptedInVolunteer } from '@lib/reminders/loadVolunteerReminderChannels';
import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import type { ReminderTargetType } from '@lib/database';
import { getEventState } from '@lib/event';
import { loadOptedInVolunteers } from '@lib/reminders/loadVolunteerReminderChannels';
import db, { tEvents, tUsersEventsFavourites } from '@lib/database';

import { kReminderTargetType } from '@lib/database';

export { loadOptedInVolunteers };
export type { OptedInVolunteer };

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
 * Number of hours after `eventEndTime` that an event remains active in the reminder sweeper,
 * ensuring post-event tear-down shifts are covered.
 */
export const kReminderPostEventMarginHours = 24;

/**
 * Loads all events that have not yet passed `kReminderPostEventMarginHours` beyond `eventEndTime`,
 * split into events currently overlapping `[now, windowEnd]` (plus `kReminderPreEventMarginHours`
 * before start) and the earliest future event start time.
 */
export async function loadActiveAndUpcomingEvents(
    now: Temporal.ZonedDateTime,
    windowEnd: Temporal.ZonedDateTime): Promise<{
        activeEvents: ReminderEvent[];
        nextEventStartTime?: Temporal.ZonedDateTime;
    }>
{
    const minEndTime = now.subtract({ hours: kReminderPostEventMarginHours });
    const events = await db.selectFrom(tEvents)
        .where(tEvents.eventEndTime.greaterOrEqual(minEndTime))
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
 * Resolves the human-readable room name for a scheduled shift assignment from either a matching
 * linked activity timeslot or the shift's own location.
 */
function resolveShiftLocationName(
    eventState: EventState,
    shift: EventShift,
    assignment: EventShiftAssignment): string | undefined
{
    if (shift.activityId !== undefined) {
        const timeslots = eventState.program.getTimeslotsForActivity(shift.activityId);
        if (timeslots.length > 0 && (
            shift.locationId === undefined ||
            timeslots.some(slot => slot.locationId === shift.locationId)))
        {
            const matchingSlot = timeslots.find(slot =>
                slot.startMs < assignment.endMs && assignment.startMs < slot.endMs);
            if (matchingSlot) {
                const name = eventState.program.getLocation(matchingSlot.locationId)?.name;
                if (name)
                    return name;
            }
        }
    }

    if (shift.locationId !== undefined)
        return eventState.program.getLocation(shift.locationId)?.name;

    return undefined;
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

    const favouriteRowsPromise = includeFavourites && event.festivalId !== undefined
        ? db.selectFrom(tUsersEventsFavourites)
            .where(tUsersEventsFavourites.eventId.equals(event.eventId)
                .and(tUsersEventsFavourites.userId.in(userIds)))
            .select({
                activityId: tUsersEventsFavourites.activityId,
                userId: tUsersEventsFavourites.userId,
            })
            .executeSelectMany()
        : Promise.resolve([]);

    const [ eventState, favouriteRows ] = await Promise.all([
        getEventState(event.eventId),
        favouriteRowsPromise,
    ]);

    if (!eventState)
        return [];

    const windowStartMs = windowStart.epochMilliseconds;
    const windowEndMs = windowEnd.epochMilliseconds;

    const reminders: UpcomingReminder[] = [];
    const shiftActivityKeys = new Set<string>();

    for (const volunteer of optedIn.values()) {
        for (const assignment of eventState.shifts.getAssignmentsForVolunteer(volunteer.userId)) {
            if (assignment.startMs < windowStartMs || assignment.startMs > windowEndMs)
                continue;

            const shift = eventState.shifts.getShift(assignment.shiftId);
            if (!shift)
                continue;

            if (shift.activityId !== undefined) {
                shiftActivityKeys.add(
                    `${volunteer.userId}:${shift.activityId}:${assignment.startMs}`);
            }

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
                targetId: assignment.id,
                targetStartTime: Temporal.Instant.fromEpochMilliseconds(assignment.startMs)
                    .toZonedDateTimeISO(event.timeZone),
                title: shift.name,
                location: resolveShiftLocationName(eventState, shift, assignment),
            });
        }
    }

    for (const row of favouriteRows) {
        const volunteer = optedIn.get(row.userId);
        if (!volunteer)
            continue;

        const activity = eventState.program.getActivity(row.activityId);
        if (!activity)
            continue;

        for (const timeslot of eventState.program.getTimeslotsForActivity(row.activityId)) {
            if (timeslot.startMs < windowStartMs || timeslot.startMs > windowEndMs)
                continue;

            // Avoid double-reminding when the volunteer already has a shift on this exact activity.
            if (shiftActivityKeys.has(`${row.userId}:${row.activityId}:${timeslot.startMs}`))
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
                targetId: timeslot.id,
                targetStartTime: Temporal.Instant.fromEpochMilliseconds(timeslot.startMs)
                    .toZonedDateTimeISO(event.timeZone),
                title: activity.title,
                location: eventState.program.getLocation(timeslot.locationId)?.name,
            });
        }
    }

    return reminders;
}
