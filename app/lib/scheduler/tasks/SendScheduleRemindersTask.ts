// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import { ReminderPublisher } from '@lib/reminders/ReminderPublisher';
import { Task } from '../Task';
import { formatDate } from '@lib/Temporal';
import { isPhoneReminderChannel } from '@lib/reminders/ReminderChannels';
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
 * Default interval between sweeper runs while an event is active (2 minutes).
 */
const kDefaultActiveIntervalMs = 2 * 60 * 1000;

/**
 * Default interval between sweeper runs when reminders are disabled or no event is scheduled
 * (1 hour).
 */
const kDefaultIdleIntervalMs = 60 * 60 * 1000;

/**
 * Default maximum sleep interval when waiting for a future event so newly created events are
 * noticed promptly (24 hours).
 */
const kDefaultMaxSleepIntervalMs = 24 * 60 * 60 * 1000;

/**
 * Default lead time in minutes when `schedule-reminders-lead-minutes` is unset or invalid.
 */
const kDefaultLeadMinutes = 30;

/**
 * Interval configuration resolved from system settings (with defaults applied).
 */
interface SweeperIntervals {
    activeIntervalMs: number;
    idleIntervalMs: number;
    maxSleepIntervalMs: number;
}

/**
 * Converts a positive configured value to milliseconds, falling back to `defaultMs` when unset or
 * non-positive.
 */
function resolveIntervalMs(
    configured: number | undefined, unitMs: number, defaultMs: number): number
{
    return configured && configured > 0 ? configured * unitMs : defaultMs;
}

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
    now: Temporal.ZonedDateTime,
    intervals: SweeperIntervals,
    nextEventStartTime?: Temporal.ZonedDateTime): number
{
    if (!nextEventStartTime)
        return intervals.idleIntervalMs;

    const wakeAtMs = nextEventStartTime.subtract({
        hours: kReminderPreEventMarginHours,
    }).epochMilliseconds;

    const delayMs = wakeAtMs - now.epochMilliseconds;
    if (delayMs <= intervals.activeIntervalMs)
        return intervals.activeIntervalMs;

    return Math.min(delayMs, intervals.maxSleepIntervalMs);
}

/**
 * Repeating sweeper task that dispatches opt-in Email, SMS, and WhatsApp reminders shortly before a
 * volunteer's upcoming shifts (and optionally favourited program events). Deduplicates deliveries
 * via `tScheduleReminders` so edits, deletions, and opt-outs take effect automatically without
 * needing per-shift task cancellation.
 */
export class SendScheduleRemindersTask extends Task {
    override async execute(): Promise<boolean> {
        const settings = await readSettings([
            'schedule-reminders-active-interval-minutes',
            'schedule-reminders-channel-email',
            'schedule-reminders-channel-sms',
            'schedule-reminders-channel-whatsapp',
            'schedule-reminders-idle-interval-minutes',
            'schedule-reminders-include-favourites',
            'schedule-reminders-lead-minutes',
            'schedule-reminders-max-sleep-interval-minutes',
        ]);

        const intervals: SweeperIntervals = {
            activeIntervalMs: resolveIntervalMs(
                settings['schedule-reminders-active-interval-minutes'],
                60 * 1000,
                kDefaultActiveIntervalMs),
            idleIntervalMs: resolveIntervalMs(
                settings['schedule-reminders-idle-interval-minutes'],
                60 * 1000,
                kDefaultIdleIntervalMs),
            maxSleepIntervalMs: resolveIntervalMs(
                settings['schedule-reminders-max-sleep-interval-minutes'],
                60 * 1000,
                kDefaultMaxSleepIntervalMs),
        };

        const enabledChannels = new Set<ReminderDeliveryChannel>();
        if (settings['schedule-reminders-channel-email'])
            enabledChannels.add('email');
        if (settings['schedule-reminders-channel-sms'])
            enabledChannels.add('sms');
        if (settings['schedule-reminders-channel-whatsapp'])
            enabledChannels.add('whatsapp');

        if (!enabledChannels.size) {
            this.setIntervalForRepeatingTask(intervals.idleIntervalMs);
            this.log.info('No schedule reminder channels are enabled; skipping.');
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
            this.setIntervalForRepeatingTask(
                computeIdleIntervalMs(now, intervals, nextEventStartTime));
            this.log.info('No active events within the reminder window; sleeping.');
            return true;
        }

        this.setIntervalForRepeatingTask(intervals.activeIntervalMs);

        const optedIn = await loadOptedInVolunteers(enabledChannels);
        if (!optedIn.size) {
            this.log.info('No volunteers have opted in to enabled reminder channels; skipping.');
            return true;
        }

        let dispatchedCount = 0;
        for (const event of activeEvents) {
            try {
                dispatchedCount += await this.processEvent(
                    event, optedIn, enabledChannels, now, windowEnd, includeFavourites);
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
        enabledChannels: ReadonlySet<ReminderDeliveryChannel>,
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
            if (!enabledChannels.has(reminder.channel) || !this.hasContactAddress(reminder))
                continue;

            try {
                const inserted = await db.insertInto(tScheduleReminders)
                    .set({
                        eventId: reminder.eventId,
                        userId: reminder.userId,
                        targetType: reminder.targetType,
                        targetId: reminder.targetId,
                        targetStartTime: reminder.targetStartTime,
                        reminderChannel: reminder.channel === 'whatsapp'
                            ? kReminderChannel.WhatsApp
                            : reminder.channel === 'sms'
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
        return isPhoneReminderChannel(reminder.channel)
            ? !!reminder.phoneNumber
            : !!reminder.emailAddress;
    }
}
