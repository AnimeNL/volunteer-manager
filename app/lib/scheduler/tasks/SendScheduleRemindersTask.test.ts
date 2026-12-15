// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SendScheduleRemindersTask } from './SendScheduleRemindersTask';
import { TaskContext } from '../TaskContext';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { kReminderTargetType } from '@lib/database';

const mockLoadEvents = vi.fn();
const mockLoadOptedIn = vi.fn();
const mockLoadUpcoming = vi.fn();
const mockPublish = vi.fn();
const mockPublisherInit = vi.fn();
const mockReadSettings = vi.fn();
const mockResolveDomain = vi.fn();

vi.mock('@lib/Settings', () => ({
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

vi.mock('./reminders/loadUpcomingReminders', () => ({
    kReminderPreEventMarginHours: 24,
    loadActiveAndUpcomingEvents: (...args: unknown[]) => mockLoadEvents(...args),
    loadOptedInVolunteers: (...args: unknown[]) => mockLoadOptedIn(...args),
    loadUpcomingRemindersForEvent: (...args: unknown[]) => mockLoadUpcoming(...args),
}));

vi.mock('@lib/reminders/resolveEventDomain', () => ({
    resolveEventDomain: (...args: unknown[]) => mockResolveDomain(...args),
}));

vi.mock('@lib/reminders/ReminderPublisher', () => ({
    ReminderPublisher: class {
        initialise() { return mockPublisherInit(); }
        publish(...args: unknown[]) { return mockPublish(...args); }
    },
}));

describe('SendScheduleRemindersTask', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockPublisherInit.mockResolvedValue(undefined);
        mockPublish.mockResolvedValue(true);
        mockResolveDomain.mockResolvedValue('crew.animecon.nl');
    });

    function createTaskContext() {
        const context = TaskContext.forEphemeralTask('SendScheduleRemindersTask', {});
        context.setIntervalForRepeatingTask(/* initial= */ 1000, /* force= */ true);
        return context;
    }

    it('skips execution and sleeps for 1 hour when no reminder channels are enabled', async () => {
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-include-favourites': false,
            'schedule-reminders-lead-minutes': 30,
        });

        const context = createTaskContext();
        const task = new SendScheduleRemindersTask(context);

        expect(await task.execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(60 * 60 * 1000);
        expect(mockLoadEvents).not.toHaveBeenCalled();
    });

    it('scales the interval up to 24 hours when no events are currently active', async () => {
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-include-favourites': false,
            'schedule-reminders-lead-minutes': 30,
        });

        mockLoadEvents.mockResolvedValue({
            activeEvents: [],
            nextEventStartTime: Temporal.Now.zonedDateTimeISO('UTC').add({ days: 10 }),
        });

        const context = createTaskContext();
        const task = new SendScheduleRemindersTask(context);

        expect(await task.execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(24 * 60 * 60 * 1000);
        expect(mockLoadOptedIn).not.toHaveBeenCalled();
    });

    it('wakes up as soon as the next event enters the 24-hour pre-event margin', async () => {
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-include-favourites': false,
            'schedule-reminders-lead-minutes': 30,
        });

        mockLoadEvents.mockResolvedValue({
            activeEvents: [],
            nextEventStartTime: Temporal.Now.zonedDateTimeISO('UTC').add({ hours: 25 }),
        });

        const context = createTaskContext();
        const task = new SendScheduleRemindersTask(context);

        expect(await task.execute()).toBe(true);
        expect(context.intervalMsForTesting).toBeGreaterThan(55 * 60 * 1000);
        expect(context.intervalMsForTesting).toBeLessThanOrEqual(60 * 60 * 1000);
    });

    it('dispatches unsent reminders, skips duplicates, and handles rescheduled start times',
        async () =>
    {
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-include-favourites': true,
            'schedule-reminders-lead-minutes': 30,
        });

        const startTime1 = Temporal.ZonedDateTime.from('2026-06-13T08:00:00Z[UTC]');
        const startTime2 = Temporal.ZonedDateTime.from('2026-06-13T08:15:00Z[UTC]');

        mockLoadEvents.mockResolvedValue({
            activeEvents: [
                {
                    eventId: 1,
                    festivalId: 100,
                    name: 'AnimeCon 2026',
                    slug: '2026',
                    timeZone: 'Europe/Amsterdam',
                    startTime: startTime1.subtract({ days: 1 }),
                    endTime: startTime1.add({ days: 1 }),
                },
            ],
        });

        mockLoadOptedIn.mockResolvedValue(new Map([
            [ 10, {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                phoneNumber: '+31612345678',
                channel: 'sms',
            } ],
            [ 11, {
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                channel: 'email',
            } ],
        ]));

        mockLoadUpcoming.mockResolvedValue([
            // Already sent for startTime1 — should be skipped.
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 10,
                shortName: 'Sara',
                phoneNumber: '+31612345678',
                channel: 'sms',
                targetType: kReminderTargetType.Shift,
                targetId: 501,
                targetStartTime: startTime1,
                title: 'Main Stage Doors',
                location: 'Amazon Room',
            },
            // Same shift rescheduled to startTime2 — should be sent.
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 10,
                shortName: 'Sara',
                phoneNumber: '+31612345678',
                channel: 'sms',
                targetType: kReminderTargetType.Shift,
                targetId: 501,
                targetStartTime: startTime2,
                title: 'Main Stage Doors',
                location: 'Amazon Room',
            },
            // Favourited event for Max via email — should be sent.
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                channel: 'email',
                targetType: kReminderTargetType.Favourite,
                targetId: 902,
                targetStartTime: startTime2,
                title: 'Cosplay Competition',
                location: 'Main Hall',
            },
        ]);

        // Already-sent lookup returns shift 501 at startTime1 only.
        mockConnection.expect('selectManyRows', () => [
            {
                userId: 10,
                targetType: kReminderTargetType.Shift,
                targetId: 501,
                targetStartTime: '2026-06-13 08:00:00',
            },
        ]);

        // Two inserts for the two pending reminders.
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('insert', () => 1);

        const context = createTaskContext();
        const task = new SendScheduleRemindersTask(context);

        expect(await task.execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(2 * 60 * 1000);
        expect(mockPublish).toHaveBeenCalledTimes(2);

        // 08:15 UTC = 10:15 Europe/Amsterdam (CEST)
        expect(mockPublish).toHaveBeenNthCalledWith(
            1,
            'sms',
            expect.objectContaining({ userId: 10, phoneNumber: '+31612345678' }),
            expect.objectContaining({
                kind: 'shift',
                startTime: '10:15',
                title: 'Main Stage Doors',
            }));

        expect(mockPublish).toHaveBeenNthCalledWith(
            2,
            'email',
            expect.objectContaining({ userId: 11, emailAddress: 'max@animecon.nl' }),
            expect.objectContaining({
                kind: 'favourited event',
                startTime: '10:15',
                title: 'Cosplay Competition',
            }));
    });

    it('skips reminders on disabled channels during fan-out and dispatches WhatsApp when enabled',
        async () =>
    {
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-channel-whatsapp': true,
            'schedule-reminders-include-favourites': false,
            'schedule-reminders-lead-minutes': 30,
        });

        const startTime = Temporal.ZonedDateTime.from('2026-06-13T08:15:00Z[UTC]');

        mockLoadEvents.mockResolvedValue({
            activeEvents: [
                {
                    eventId: 1,
                    name: 'AnimeCon 2026',
                    slug: '2026',
                    timeZone: 'Europe/Amsterdam',
                    startTime: startTime.subtract({ days: 1 }),
                    endTime: startTime.add({ days: 1 }),
                },
            ],
        });

        mockLoadOptedIn.mockResolvedValue(new Map([
            [ 11, {
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                channel: 'email',
            } ],
            [ 12, {
                userId: 12,
                shortName: 'Lina',
                phoneNumber: '+31687654321',
                channel: 'whatsapp',
            } ],
        ]));

        mockLoadUpcoming.mockResolvedValue([
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 10,
                shortName: 'Sara',
                phoneNumber: '+31612345678',
                channel: 'sms',
                targetType: kReminderTargetType.Shift,
                targetId: 501,
                targetStartTime: startTime,
                title: 'Main Stage Doors',
            },
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                channel: 'email',
                targetType: kReminderTargetType.Shift,
                targetId: 502,
                targetStartTime: startTime,
                title: 'Info Desk',
            },
            {
                eventId: 1,
                eventName: 'AnimeCon 2026',
                eventSlug: '2026',
                eventTimeZone: 'Europe/Amsterdam',
                userId: 12,
                shortName: 'Lina',
                phoneNumber: '+31687654321',
                channel: 'whatsapp',
                targetType: kReminderTargetType.Shift,
                targetId: 503,
                targetStartTime: startTime,
                title: 'Briefing',
                location: 'VIP Room',
            },
        ]);

        mockConnection.expect('selectManyRows', () => []);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('insert', () => 1);

        const context = createTaskContext();
        expect(await new SendScheduleRemindersTask(context).execute()).toBe(true);
        expect(mockLoadOptedIn).toHaveBeenCalledWith(
            new Set([ 'email', 'whatsapp' ]),
            { onlyDryRunParticipants: false });
        expect(mockPublish).toHaveBeenCalledTimes(2);
        expect(mockPublish).toHaveBeenNthCalledWith(
            1,
            'email',
            expect.objectContaining({ userId: 11 }),
            expect.objectContaining({ title: 'Info Desk' }));
        expect(mockPublish).toHaveBeenNthCalledWith(
            2,
            'whatsapp',
            expect.objectContaining({ userId: 12, phoneNumber: '+31687654321' }),
            expect.objectContaining({ title: 'Briefing', location: 'VIP Room' }));
    });

    it('respects configured minute-based active, idle, and max-sleep interval settings',
        async () =>
    {
        // Custom idle interval when no channels are enabled:
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': false,
            'schedule-reminders-channel-sms': false,
            'schedule-reminders-idle-interval-minutes': 15,
        });

        let context = createTaskContext();
        expect(await new SendScheduleRemindersTask(context).execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(15 * 60 * 1000);

        // Custom max sleep interval when waiting for a distant future event:
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-email': true,
            'schedule-reminders-max-sleep-interval-minutes': 360,
        });
        mockLoadEvents.mockResolvedValue({
            activeEvents: [],
            nextEventStartTime: Temporal.Now.zonedDateTimeISO('UTC').add({ days: 10 }),
        });

        context = createTaskContext();
        expect(await new SendScheduleRemindersTask(context).execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(360 * 60 * 1000);

        // Custom active interval when an event is active:
        mockReadSettings.mockResolvedValue({
            'schedule-reminders-channel-sms': true,
            'schedule-reminders-active-interval-minutes': 5,
        });
        mockLoadEvents.mockResolvedValue({
            activeEvents: [
                {
                    eventId: 1,
                    name: 'AnimeCon 2026',
                    slug: '2026',
                    timeZone: 'Europe/Amsterdam',
                    startTime: Temporal.Now.zonedDateTimeISO('UTC').subtract({ hours: 1 }),
                    endTime: Temporal.Now.zonedDateTimeISO('UTC').add({ hours: 12 }),
                },
            ],
        });
        mockLoadOptedIn.mockResolvedValue(new Map());

        context = createTaskContext();
        expect(await new SendScheduleRemindersTask(context).execute()).toBe(true);
        expect(context.intervalMsForTesting).toBe(5 * 60 * 1000);
    });

    it('applies the global dry-run offset and restricts opted-in lookup to dry-run participants',
        async () =>
    {
        const offsetSeconds = 48 * 60 * 60;  // +48 hours
        mockReadSettings.mockResolvedValue({
            'schedule-dry-run-enabled': true,
            'schedule-dry-run-time-offset-seconds': offsetSeconds,
            'schedule-reminders-channel-email': true,
            'schedule-reminders-lead-minutes': 30,
        });

        const wallBefore = Temporal.Now.instant().epochMilliseconds;
        mockLoadEvents.mockResolvedValue({
            activeEvents: [
                {
                    eventId: 1,
                    name: 'AnimeCon 2026',
                    slug: '2026',
                    timeZone: 'Europe/Amsterdam',
                    startTime: Temporal.Now.zonedDateTimeISO('UTC').add({ hours: 47 }),
                    endTime: Temporal.Now.zonedDateTimeISO('UTC').add({ hours: 60 }),
                },
            ],
        });
        mockLoadOptedIn.mockResolvedValue(new Map());

        const context = createTaskContext();
        expect(await new SendScheduleRemindersTask(context).execute()).toBe(true);

        const [ effectiveNow ] = mockLoadEvents.mock.calls[0] as [ Temporal.ZonedDateTime ];
        const deltaSeconds = (effectiveNow.epochMilliseconds - wallBefore) / 1000;
        expect(deltaSeconds).toBeGreaterThanOrEqual(offsetSeconds - 5);
        expect(deltaSeconds).toBeLessThanOrEqual(offsetSeconds + 5);

        expect(mockLoadOptedIn).toHaveBeenCalledWith(
            expect.any(Set),
            { onlyDryRunParticipants: true });
    });
});
