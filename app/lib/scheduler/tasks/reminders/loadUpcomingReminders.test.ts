// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildTestEventState, ms, zdt } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import {
    kReminderPostEventMarginHours, loadActiveAndUpcomingEvents, loadOptedInVolunteers,
    loadUpcomingRemindersForEvent,
} from './loadUpcomingReminders';

import { kActivityType, kReminderTargetType } from '@lib/database';

const mockGetEventState = vi.fn();

vi.mock('@lib/event', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/event')>();
    return {
        ...actual,
        getEventState: (...args: unknown[]) => mockGetEventState(...args),
    };
});

describe('loadUpcomingReminders', () => {
    const mockConnection = useMockConnection();

    const kNow = zdt('2026-06-13T09:30:00Z', 'UTC');
    const kWindowEnd = kNow.add({ minutes: 30 });

    const kEvent = {
        eventId: 1,
        festivalId: 100,
        name: 'AnimeCon 2026',
        slug: '2026',
        timeZone: 'Europe/Amsterdam',
        startTime: zdt('2026-06-12T08:00:00Z', 'UTC'),
        endTime: zdt('2026-06-14T20:00:00Z', 'UTC'),
    };

    const kSara = {
        userId: 10,
        shortName: 'Sara',
        emailAddress: 'sara@animecon.nl',
        phoneNumber: '+31612345678',
        channel: 'sms' as const,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('separates active events within 24h from future events and includes 24h post-event margin',
        async () =>
    {
        const postEventNow = zdt('2026-06-15T10:00:00Z', 'UTC');
        const postEventWindowEnd = postEventNow.add({ minutes: 30 });

        let queriedCutoffParam: unknown;
        mockConnection.expect('selectManyRows', (_query, params) => {
            queriedCutoffParam = params[0];
            return [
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
            ];
        });

        const { activeEvents, nextEventStartTime } =
            await loadActiveAndUpcomingEvents(postEventNow, postEventWindowEnd);

        const expectedCutoff = postEventNow.subtract({ hours: kReminderPostEventMarginHours });
        expect(queriedCutoffParam).toEqual(expectedCutoff.toInstant());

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

    it('merges shifts and favourites while resolving activity-linked room names', async () => {
        const optedIn = new Map([ [ 10, kSara ] ]);

        mockGetEventState.mockResolvedValue(buildTestEventState({
            areas: [
                { id: 1, name: 'Main Building', type: kActivityType.Program },
            ],
            locations: [
                { id: 50, areaId: 1, name: 'Amazon Room', type: kActivityType.Program },
                { id: 51, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 52, areaId: 1, name: 'Workshop Room', type: kActivityType.Program },
            ],
            activities: [
                { id: 77, title: 'Opening Ceremony', type: kActivityType.Program, visible: true },
                { id: 88, title: 'Cosplay Competition', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 900,
                    activityId: 77,
                    locationId: 52,
                    startMs: ms('2026-06-13T08:00:00Z', 'UTC'),
                    endMs: ms('2026-06-13T09:00:00Z', 'UTC'),
                },
                {
                    id: 901,
                    activityId: 77,
                    locationId: 50,
                    startMs: ms('2026-06-13T10:00:00Z', 'UTC'),
                    endMs: ms('2026-06-13T11:00:00Z', 'UTC'),
                },
                {
                    id: 902,
                    activityId: 88,
                    locationId: 51,
                    startMs: ms('2026-06-13T09:45:00Z', 'UTC'),
                    endMs: ms('2026-06-13T10:45:00Z', 'UTC'),
                },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew' },
            ],
            volunteers: [
                {
                    id: 10,
                    name: 'Sara Visser',
                    firstName: 'Sara',
                    participations: [ { teamId: 1, roleId: 1 } ],
                },
            ],
            shifts: [
                // No shift.locationId set: resolves room name from the overlapping timeslot 901.
                { id: 201, teamId: 1, name: 'Main Stage Doors', activityId: 77 },
            ],
            assignments: [
                {
                    id: 501,
                    shiftId: 201,
                    userId: 10,
                    startMs: ms('2026-06-13T10:00:00Z', 'UTC'),
                    endMs: ms('2026-06-13T11:00:00Z', 'UTC'),
                },
            ],
        }));

        mockConnection.expect('selectManyRows', () => [
            { activityId: 77, userId: 10 },
            { activityId: 88, userId: 10 },
        ]);

        const reminders = await loadUpcomingRemindersForEvent(
            kEvent, optedIn, kNow, kWindowEnd, /* includeFavourites= */ true);

        expect(reminders).toHaveLength(2);
        expect(reminders[0]).toMatchObject({
            targetType: kReminderTargetType.Shift,
            targetId: 501,
            title: 'Main Stage Doors',
            location: 'Amazon Room',
        });
        expect(reminders[1]).toMatchObject({
            targetType: kReminderTargetType.Favourite,
            targetId: 902,
            title: 'Cosplay Competition',
            location: 'Main Hall',
        });
    });

    it('loads tear-down shifts within 24h after eventEndTime', async () => {
        const tearDownNow = zdt('2026-06-15T09:45:00Z', 'UTC');
        const tearDownWindowEnd = tearDownNow.add({ minutes: 30 });

        const optedIn = new Map([ [ 10, kSara ] ]);

        mockGetEventState.mockResolvedValue(buildTestEventState({
            event: {
                id: 1,
                startTime: kEvent.startTime,
                endTime: kEvent.endTime,
                timeZone: 'Europe/Amsterdam',
            },
            areas: [
                { id: 1, name: 'Logistics', type: kActivityType.Internal },
            ],
            locations: [
                { id: 60, areaId: 1, name: 'Loading Bay', type: kActivityType.Internal },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew' },
            ],
            volunteers: [
                {
                    id: 10,
                    name: 'Sara Visser',
                    firstName: 'Sara',
                    participations: [ { teamId: 1, roleId: 1 } ],
                },
            ],
            shifts: [
                { id: 205, teamId: 1, name: 'Tear-down Packing', locationId: 60 },
            ],
            assignments: [
                {
                    id: 505,
                    shiftId: 205,
                    userId: 10,
                    startMs: ms('2026-06-15T10:00:00Z', 'UTC'),
                    endMs: ms('2026-06-15T12:00:00Z', 'UTC'),
                },
            ],
        }));

        const reminders = await loadUpcomingRemindersForEvent(
            kEvent, optedIn, tearDownNow, tearDownWindowEnd, /* includeFavourites= */ false);

        expect(reminders).toHaveLength(1);
        expect(reminders[0]).toMatchObject({
            targetType: kReminderTargetType.Shift,
            targetId: 505,
            title: 'Tear-down Packing',
            location: 'Loading Bay',
        });
    });

    it('skips querying favourites when includeFavourites is disabled', async () => {
        const optedIn = new Map([
            [ 10, {
                userId: 10,
                shortName: 'Sara',
                emailAddress: 'sara@animecon.nl',
                channel: 'email' as const,
            } ],
        ]);

        mockGetEventState.mockResolvedValue(buildTestEventState());

        const reminders = await loadUpcomingRemindersForEvent(
            kEvent, optedIn, kNow, kWindowEnd, /* includeFavourites= */ false);

        expect(reminders).toEqual([]);
    });
});
