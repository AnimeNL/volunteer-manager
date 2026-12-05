// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { ReminderPublisher } from '@lib/reminders/ReminderPublisher';
import { Task } from '../Task';
import { formatDate } from '@lib/Temporal';
import {
    loadActiveAndUpcomingEvents, loadOptedInVolunteers, loadUpcomingRemindersForEvent,
    type ReminderEvent, type UpcomingReminder,
} from './reminders/loadUpcomingReminders';
import { readSettings } from '@lib/Settings';
import { resolveEventDomain } from '@lib/reminders/resolveEventDomain';
import db, { tScheduleReminders } from '@lib/database';

import { kReminderChannel, kReminderTargetType } from '@lib/database/Types';
import { kReminderPreEventMarginHours } from './reminders/loadUpcomingReminders';

/**
 * Interval between sweeper runs while an event is active (2 minutes).
 */
const kActiveIntervalMs = 2 * 60 * 1000;

/**
 * Interval between sweeper runs when reminders are disabled or no event is scheduled (1 hour).
 */
const kIdleIntervalMs = 60 * 60 * 1000;

/**
 * Maximum sleep interval when waiting for a future event so newly created events are noticed
 * promptly (24 hours).
 */
const kMaxSleepIntervalMs = 24 * 60 * 60 * 1000;

/**
 * Default lead time in minutes when `schedule-reminders-lead-minutes` is unset or invalid.
 */
const kDefaultLeadMinutes = 30;

/**
 * Builds a stable deduplication key for a reminder occurrence.
 */
function reminderKey(
    userId: number, targetType: string, targetId: number,
    targetStartTime: Temporal.ZonedDateTime): string
{
    return `${userId}:${targetType}:${targetId}:${targetStartTime.epochMilliseconds}`;
}

/**
 * Computes the next repeating task interval when no events are currently active, waking up as soon
 * as the next event enters `kReminderPreEventMarginHours`.
 */
function computeIdleIntervalMs(
    now: Temporal.ZonedDateTime, nextEventStartTime?: Temporal.ZonedDateTime): number
{
    if (!nextEventStartTime)
        return kIdleIntervalMs;

    const wakeAtMs = nextEventStartTime.subtract({
        hours: kReminderPreEventMarginHours,
    }).epochMilliseconds;

    const delayMs = wakeAtMs - now.epochMilliseconds;
    if (delayMs <= kActiveIntervalMs)
        return kActiveIntervalMs;

    return Math.min(delayMs, kMaxSleepIntervalMs);
}

/**
 * Repeating sweeper task that dispatches opt-in Email and SMS reminders shortly before a
 * volunteer's upcoming shifts (and optionally favourited program events). Deduplicates deliveries
 * via `tScheduleReminders` so edits, deletions, and opt-outs take effect automatically without
 * needing per-shift task cancellation.
 */
export class SendScheduleRemindersTask extends Task {
    override async execute(): Promise<boolean> {
        const settings = await readSettings([
            'schedule-reminders-enabled',
            'schedule-reminders-include-favourites',
            'schedule-reminders-lead-minutes',
        ]);

        if (!settings['schedule-reminders-enabled']) {
            this.setIntervalForRepeatingTask(kIdleIntervalMs);
            this.log.info('Schedule reminders are disabled; skipping.');
            return true;
        }

        const configuredLeadMinutes = settings['schedule-reminders-lead-minutes'];
        const leadMinutes = configuredLeadMinutes && configuredLeadMinutes > 0
            ? configuredLeadMinutes
            : kDefaultLeadMinutes;

        const includeFavourites = !!settings['schedule-reminders-include-favourites'];

        const now = Temporal.Now.zonedDateTimeISO('UTC');
        const windowEnd = now.add({ minutes: leadMinutes });

        const { activeEvents, nextEventStartTime } =
            await loadActiveAndUpcomingEvents(now, windowEnd);

        if (!activeEvents.length) {
            this.setIntervalForRepeatingTask(computeIdleIntervalMs(now, nextEventStartTime));
            this.log.info('No active events within the reminder window; sleeping.');
            return true;
        }

        this.setIntervalForRepeatingTask(kActiveIntervalMs);

        const optedIn = await loadOptedInVolunteers();
        if (!optedIn.size) {
            this.log.info('No volunteers have opted in to reminders; skipping.');
            return true;
        }

        let dispatchedCount = 0;
        for (const event of activeEvents) {
            try {
                dispatchedCount += await this.processEvent(
                    event, optedIn, now, windowEnd, includeFavourites);
            } catch (error: any) {
                this.log.error(
                    `Failed to process reminders for event ${event.slug}: ${error?.message ?? error}`);
            }
        }

        this.log.info(`Dispatched ${dispatchedCount} schedule reminder(s).`);
        return true;
    }

    private async processEvent(
        event: ReminderEvent,
        optedIn: Awaited<ReturnType<typeof loadOptedInVolunteers>>,
        now: Temporal.ZonedDateTime,
        windowEnd: Temporal.ZonedDateTime,
        includeFavourites: boolean): Promise<number>
    {
        const candidates = await loadUpcomingRemindersForEvent(
            event, optedIn, now, windowEnd, includeFavourites);

        if (!candidates.length)
            return 0;

        const sentRows = await db.selectFrom(tScheduleReminders)
            .where(tScheduleReminders.eventId.equals(event.eventId))
                .and(tScheduleReminders.targetStartTime.greaterOrEqual(now))
                .and(tScheduleReminders.targetStartTime.lessOrEqual(windowEnd))
            .select({
                userId: tScheduleReminders.userId,
                targetType: tScheduleReminders.targetType,
                targetId: tScheduleReminders.targetId,
                targetStartTime: tScheduleReminders.targetStartTime,
            })
            .executeSelectMany();

        const sentKeys = new Set(sentRows.map(row =>
            reminderKey(row.userId, row.targetType, row.targetId, row.targetStartTime)));

        const pending = candidates.filter(candidate =>
            !sentKeys.has(reminderKey(
                candidate.userId,
                candidate.targetType,
                candidate.targetId,
                candidate.targetStartTime)));

        if (!pending.length)
            return 0;

        const domain = await resolveEventDomain(event.eventId);
        const publisher = new ReminderPublisher(domain);
        await publisher.initialise();

        let dispatched = 0;
        for (const reminder of pending) {
            if (!this.hasContactAddress(reminder))
                continue;

            try {
                const inserted = await db.insertInto(tScheduleReminders)
                    .set({
                        eventId: reminder.eventId,
                        userId: reminder.userId,
                        targetType: reminder.targetType,
                        targetId: reminder.targetId,
                        targetStartTime: reminder.targetStartTime,
                        reminderChannel: reminder.channel === 'sms'
                            ? kReminderChannel.Sms
                            : kReminderChannel.Email,
                        reminderSent: db.currentZonedDateTime(),
                    })
                    .onConflictDoNothing()
                    .executeInsert();

                if (!inserted)
                    continue;

                const published = await publisher.publish(reminder.channel, {
                    userId: reminder.userId,
                    shortName: reminder.shortName,
                    emailAddress: reminder.emailAddress,
                    phoneNumber: reminder.phoneNumber,
                }, {
                    event: reminder.eventName,
                    eventSlug: reminder.eventSlug,
                    kind: reminder.targetType === kReminderTargetType.Shift
                        ? 'shift'
                        : 'favourited event',
                    location: reminder.location,
                    startTime: formatDate(
                        reminder.targetStartTime.withTimeZone(reminder.eventTimeZone), 'HH:mm'),
                    title: reminder.title,
                });

                if (published)
                    dispatched++;
            } catch (error: any) {
                this.log.error(
                    `Failed to dispatch ${reminder.channel} reminder for user ` +
                    `${reminder.userId}: ${error?.message ?? error}`);
            }
        }

        return dispatched;
    }

    private hasContactAddress(reminder: UpcomingReminder): boolean {
        return reminder.channel === 'sms'
            ? !!reminder.phoneNumber
            : !!reminder.emailAddress;
    }
}
