// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    loadActiveAndUpcomingEvents, loadOptedInVolunteers, loadUpcomingRemindersForEvent,
} from './loadUpcomingReminders';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { kReminderTargetType } from '@lib/database/Types';

describe('loadUpcomingReminders', () => {
    const mockConnection = useMockConnection();

    const kNow = Temporal.ZonedDateTime.from('2026-06-13T09:30:00Z[UTC]');
    const kWindowEnd = kNow.add({ minutes: 30 });

    it('separates active events within 24h from future events', async () => {
        mockConnection.expect('selectManyRows', () => [
            {
                eventId: 1,
                festivalId: 100,
                name: 'AnimeCon 2026',
                slug: '2026',
                timeZone: 'Europe/Amsterdam',
                startTime: '2026-06-12 08:00:00',
                endTime: '2026-06-14 20:00:00',
            },
            {
                eventId: 2,
                festivalId: 101,
                name: 'AnimeCon 2027',
                slug: '2027',
                timeZone: 'Europe/Amsterdam',
                startTime: '2027-06-11 08:00:00',
                endTime: '2027-06-13 20:00:00',
            },
        ]);

        const { activeEvents, nextEventStartTime } =
            await loadActiveAndUpcomingEvents(kNow, kWindowEnd);

        expect(activeEvents).toHaveLength(1);
        expect(activeEvents[0].eventId).toBe(1);
        expect(nextEventStartTime?.year).toBe(2027);
    });

    it('parses opted-in volunteers and ignores invalid or malformed channel values', async () => {
        mockConnection.expect('selectManyRows', () => [
            {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                phoneNumber: '+31612345678',
                rawValue: '"sms"',
            },
            {
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                phoneNumber: null,
                rawValue: '"email"',
            },
            {
                userId: 14,
                shortName: 'Lina',
                emailAddress: 'lina@animecon.nl',
                phoneNumber: '+31687654321',
                rawValue: '"whatsapp"',
            },
            {
                userId: 12,
                shortName: 'Invalid',
                emailAddress: 'bad@animecon.nl',
                phoneNumber: null,
                rawValue: '"push"',
            },
            {
                userId: 13,
                shortName: 'Corrupt',
                emailAddress: 'corrupt@animecon.nl',
                phoneNumber: null,
                rawValue: '{bad-json',
            },
        ]);

        const optedIn = await loadOptedInVolunteers();
        expect(optedIn.size).toBe(3);
        expect(optedIn.get(10)?.channel).toBe('sms');
        expect(optedIn.get(11)?.channel).toBe('email');
        expect(optedIn.get(14)?.channel).toBe('whatsapp');

        mockConnection.expect('selectManyRows', () => [
            {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                phoneNumber: '+31612345678',
                rawValue: '"sms"',
            },
            {
                userId: 11,
                shortName: 'Max',
                emailAddress: 'max@animecon.nl',
                phoneNumber: null,
                rawValue: '"email"',
            },
        ]);

        const emailOnly = await loadOptedInVolunteers(new Set([ 'email' ]));
        expect(emailOnly.size).toBe(1);
        expect(emailOnly.get(11)?.channel).toBe('email');
    });

    it('merges shifts and favourited events while preferring shifts on identical activity/time',
        async () =>
    {
        const event = {
            eventId: 1,
            festivalId: 100,
            name: 'AnimeCon 2026',
            slug: '2026',
            timeZone: 'Europe/Amsterdam',
            startTime: Temporal.ZonedDateTime.from('2026-06-12T08:00:00Z[UTC]'),
            endTime: Temporal.ZonedDateTime.from('2026-06-14T20:00:00Z[UTC]'),
        };

        const optedIn = new Map([
            [ 10, {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                phoneNumber: '+31612345678',
                channel: 'sms' as const,
            } ],
        ]);

        mockConnection.expect('selectManyRows', () => [
            {
                scheduleId: 501,
                userId: 10,
                startTime: '2026-06-13 10:00:00',
                shiftName: 'Main Stage Doors',
                activityId: 77,
                locationName: 'Amazon Room',
            },
        ]);

        mockConnection.expect('selectManyRows', () => [
            {
                activityId: 77,
                timeslotId: 901,
                userId: 10,
                startTime: '2026-06-13 10:00:00',
                title: 'Opening Ceremony',
                locationName: 'Amazon Room',
            },
            {
                activityId: 88,
                timeslotId: 902,
                userId: 10,
                startTime: '2026-06-13 09:45:00',
                title: 'Cosplay Competition',
                locationName: 'Main Hall',
            },
        ]);

        const reminders = await loadUpcomingRemindersForEvent(
            event, optedIn, kNow, kWindowEnd, /* includeFavourites= */ true);

        expect(reminders).toHaveLength(2);
        expect(reminders[0]).toMatchObject({
            targetType: kReminderTargetType.Shift,
            targetId: 501,
            title: 'Main Stage Doors',
        });
        expect(reminders[1]).toMatchObject({
            targetType: kReminderTargetType.Favourite,
            targetId: 902,
            title: 'Cosplay Competition',
        });
    });

    it('skips querying favourites when includeFavourites is disabled', async () => {
        const event = {
            eventId: 1,
            festivalId: 100,
            name: 'AnimeCon 2026',
            slug: '2026',
            timeZone: 'Europe/Amsterdam',
            startTime: Temporal.ZonedDateTime.from('2026-06-12T08:00:00Z[UTC]'),
            endTime: Temporal.ZonedDateTime.from('2026-06-14T20:00:00Z[UTC]'),
        };

        const optedIn = new Map([
            [ 10, {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                channel: 'email' as const,
            } ],
        ]);

        mockConnection.expect('selectManyRows', () => []);

        const reminders = await loadUpcomingRemindersForEvent(
            event, optedIn, kNow, kWindowEnd, /* includeFavourites= */ false);

        expect(reminders).toEqual([]);
    });
});
