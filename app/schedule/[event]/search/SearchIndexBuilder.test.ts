// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState } from '@lib/event';
import type { ScheduleAccessContext } from '../lib/access';
import { AccessControl } from '@lib/auth/access';
import { Cache } from '@lib/cache';
import { SearchEngine } from './SearchEngine';
import { SearchIndexBuilder } from './SearchIndexBuilder';
import { VolunteerAccess } from '../lib/access';
import { buildTestEvent, buildTestEventState, ms } from '@lib/test/eventState';

import { kActivityType } from '@lib/database';
import { kInternalActivityOffset } from '@lib/event';

function seedSettings(overrides: Partial<{
    fuzziness: number;
    limit: number;
    minimumScore: number;
    scanner: boolean;
}> = {}): void {
    const cache = Cache.getInstance('Settings');
    cache.set('schedule-enable-scanner', { value: overrides.scanner ?? false });
    cache.set('schedule-search-candidate-fuzziness', { value: overrides.fuzziness ?? 0.04 });
    cache.set('schedule-search-candidate-minimum-score', { value: overrides.minimumScore ?? 0.37 });
    cache.set('schedule-search-result-limit', { value: overrides.limit ?? 5 });
}

function createContext(params: {
    access?: AccessControl;
    enableHotel?: boolean;
    eventState: EventState;
    integrations?: ReturnType<typeof buildTestEvent>['integrations'];
    tickets?: ReturnType<typeof buildTestEvent>['tickets'];
    userId: number;
}): ScheduleAccessContext {
    const access = params.access ?? new AccessControl({});
    const event = buildTestEvent({
        flags: {
            enableBuildUp: false,
            enableHotel: params.enableHotel ?? false,
            enableRefunds: false,
            enableTearDown: false,
            enableTraining: false,
        },
        integrations: params.integrations,
        tickets: params.tickets,
    });

    return {
        access,
        currentTime: Temporal.ZonedDateTime.from('2026-06-13T13:00:00+02:00[Europe/Amsterdam]'),
        event,
        eventState: params.eventState,
        events: new Map(),
        hasTimeOffset: false,
        timeOffsetSource: 'none',
        user: { id: params.userId, name: 'Test Viewer' } as ScheduleAccessContext['user'],
        volunteers: new VolunteerAccess(params.eventState, params.userId, access, event.slug),
    };
}

describe('SearchIndexBuilder', () => {
    const t12 = ms('2026-06-13T12:00:00+02:00');
    const t14 = ms('2026-06-13T14:00:00+02:00');
    const t16 = ms('2026-06-13T16:00:00+02:00');

    it('enforces volunteer, shift, synthetic activity, and FAQ visibility boundaries', async () => {
        seedSettings({ scanner: true });
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'duty-book' }, []);
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, [
            {
                id: 1,
                icon: 'Info',
                limited: false,
                roles: [],
                teams: [],
                title: 'General Info',
                questions: [
                    {
                        id: 'radio',
                        question: 'What are the radio channels?',
                        answer: '# Channels\nUse **Channel 2** or check [Guide](https://ex.com).',
                    },
                ],
            },
            {
                id: 2,
                icon: 'Shield',
                limited: true,
                roles: [],
                teams: [ '3' ],
                title: 'Steward Protocol',
                questions: [ { id: 'gate', question: 'Gate code?', answer: 'Secret `1234`' } ],
            },
        ]);

        const eventState = buildTestEventState({
            areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
            locations: [
                { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program },
                { id: 11, areaId: 1, name: 'Stage 2', type: kActivityType.Program },
            ],
            activities: [
                { id: 500, title: 'Opening Ceremony', type: kActivityType.Program, visible: true },
                { id: 501, title: 'Cosplay Contest', type: kActivityType.Program, visible: true },
                { id: 502, title: 'Soundcheck', type: kActivityType.Program, visible: false },
            ],
            timeslots: [
                { id: 1, activityId: 500, locationId: 10, startMs: t12, endMs: t14 },
                { id: 2, activityId: 501, locationId: 11, startMs: t12, endMs: t14 },
                { id: 3, activityId: 502, locationId: 11, startMs: t14, endMs: t16 },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: false },
                { id: 2, slug: 'crew-care', name: 'Crew Care', enableDutyBook: true },
                { id: 3, slug: 'stewards', name: 'Stewards', enableDutyBook: true },
                { id: 4, slug: 'empty', name: 'Empty Team', enableDutyBook: false },
            ],
            teamVisibility: new Map([ [ 2, new Set([ 1, 4 ]) ] ]),
            shifts: [
                { id: 50, teamId: 2, name: 'Opening Ceremony', activityId: 500 },
                { id: 51, teamId: 1, name: 'Opening Crowd Control', activityId: 500 },
                { id: 52, teamId: 2, name: 'Lounge Support', locationId: 11 },
                { id: 60, teamId: 3, name: 'Shared Briefing', activityId: 500 },
                { id: 61, teamId: 3, name: 'Steward Gate', locationId: 11 },
            ],
            assignments: [
                { id: 100, shiftId: 50, userId: 10, startMs: t12, endMs: t14 },
                { id: 101, shiftId: 52, userId: 10, startMs: t14, endMs: t16 },
                { id: 102, shiftId: 60, userId: 30, startMs: t12, endMs: t14 },
                { id: 103, shiftId: 61, userId: 31, startMs: t12, endMs: t14 },
            ],
            volunteers: [
                { id: 10, name: 'Viewer Care', participations: [ { teamId: 2, roleId: 2 } ] },
                {
                    id: 20,
                    name: 'Alice Multi',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 3, roleId: 2 },
                    ],
                },
                { id: 30, name: 'Shared Steward', participations: [ { teamId: 3, roleId: 1 } ] },
                { id: 31, name: 'Hidden Steward', participations: [ { teamId: 3, roleId: 1 } ] },
            ],
        });

        const builder = new SearchIndexBuilder(createContext({ eventState, userId: 10 }));
        const { payload } = await builder.build();

        expect(payload).toBeDefined();
        expect(payload!.volunteers.map(([ id, , subtitle ]) => [ id, subtitle ])).toEqual([
            [ 20, 'Crew' ],
            [ 10, 'Crew Care' ],
        ]);
        expect(payload!.teams.map(([ slug ]) => slug)).toEqual([ 'crew', 'crew-care' ]);
        expect(payload!.activities.map(([ id, , location ]) => [ id, location ])).toEqual([
            [ 500, 'Main Hall · Main Building' ],
            [ 501, 'Stage 2 · Main Building' ],
            [ 502, 'Stage 2 · Main Building' ],
            [ kInternalActivityOffset + 52, 'Stage 2 · Main Building' ],
        ]);
        expect(payload!.shifts.map(([ activityId, name ]) => [ activityId, name ])).toEqual([
            [ 500, 'Opening Crowd Control' ],
        ]);
        expect(payload!.knowledgeCategories.map(([ id ]) => id)).toEqual([ 1 ]);
        expect(payload!.knowledgeQuestions.map(([ , id ]) => id)).toEqual([ 'radio' ]);
        expect(payload!.shortcuts.map(([ segment ]) => segment)).toEqual([
            '/schedule',
            '/scanner',
            '/duty-book',
            '/feedback',
        ]);
    });

    it('projects single-team role subtitles, permission-gated shortcuts, and ETags', async () => {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'hotels' }, new Map([
            [ 10, [ {
                checkIn: Temporal.PlainDate.from('2026-06-12'),
                checkOut: Temporal.PlainDate.from('2026-06-14'),
                firstUserId: 10,
                hotelName: 'Hotel',
                id: 1,
                roomName: '101',
            } ] ],
        ]));
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'vendors' }, [
            {
                end: Temporal.ZonedDateTime.from('2026-06-13T16:00:00+02:00[Europe/Amsterdam]'),
                firstName: 'Sam',
                id: 1,
                lastName: 'Medic',
                start: Temporal.ZonedDateTime.from('2026-06-13T10:00:00+02:00[Europe/Amsterdam]'),
                type: 'first-aid',
                vendorId: 1,
            },
        ]);

        const eventState = buildTestEventState({
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: false } ],
            volunteers: [
                { id: 10, name: 'Viewer Solo', participations: [ { teamId: 1, roleId: 2 } ] },
                { id: 11, name: 'Colleague', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        });

        const access = new AccessControl({
            grants: [
                { permission: 'event.help-requests', event: '2026' },
                { permission: 'volunteers.vendor-teams:read', event: '2026', team: '*' },
            ],
        });

        const context = createContext({ access, enableHotel: true, eventState, userId: 10 });
        const builder = new SearchIndexBuilder(context);
        const first = await builder.build();
        expect(first.payload?.volunteers.map(([ id, , subtitle ]) => [ id, subtitle ])).toEqual([
            [ 11, 'Volunteer' ],
            [ 10, 'Senior' ],
        ]);
        expect(first.payload?.shortcuts.map(([ segment ]) => segment)).toEqual([
            '/schedule',
            '/hotel',
            '/vendors/first-aid',
            '/help-requests',
            '/feedback',
        ]);
        expect(first.payload?.vendors).toEqual([
            [ 1, 'Sam Medic', 'first-aid' ],
        ]);

        const cached = await builder.build({ ifNoneMatch: `W/${first.etag}` });
        expect(cached.etag).toBe(first.etag);
        expect(cached.payload).toBeUndefined();

        const otherViewer = await new SearchIndexBuilder(
            createContext({ access, enableHotel: true, eventState, userId: 11 })).build();
        expect(otherViewer.etag).not.toBe(first.etag);

        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        const afterKnowledgeUpdate = await builder.build();
        expect(afterKnowledgeUpdate.etag).not.toBe(first.etag);
    });

    it('indexes accessible Duty Book entries and redacts hidden ones without permission', async () => {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'duty-book' }, [
            {
                authorUserId: 20,
                hidden: false,
                id: 101,
                summary: 'Lost badge at registration',
                teamId: 2,
                text: 'A visitor lost their badge near the registration desk.',
            },
            {
                authorUserId: 20,
                hidden: true,
                id: 102,
                summary: 'Confidential medical incident',
                teamId: 2,
                text: 'Private medical details for another volunteer.',
            },
            {
                authorUserId: 10,
                hidden: true,
                id: 103,
                summary: undefined,
                teamId: 2,
                text: 'Self-authored hidden report about a broken radio.',
            },
            {
                authorUserId: 30,
                hidden: false,
                id: 104,
                summary: 'Steward gate incident',
                teamId: 3,
                text: 'Only visible to stewards.',
            },
        ]);

        const eventState = buildTestEventState({
            teams: [
                { id: 2, slug: 'crew-care', name: 'Crew Care', enableDutyBook: true },
                { id: 3, slug: 'stewards', name: 'Stewards', enableDutyBook: true },
            ],
            volunteers: [
                { id: 10, name: 'Viewer', participations: [ { teamId: 2, roleId: 1 } ] },
            ],
        });

        const { payload } = await new SearchIndexBuilder(
            createContext({ eventState, userId: 10 })).build();

        expect(payload?.dutyBookEntries.map(entry => entry[0])).toEqual([ 101, 103 ]);

        const engine = new SearchEngine(payload!, '2026');
        const badgeResults = engine.search('registration').items;
        const visibleEntry = badgeResults.find(item => item.id === 'duty-book:101');
        expect(visibleEntry?.href).toBe('/schedule/2026/duty-book?team=crew-care&incident=101');
        expect(badgeResults.some(item => item.id === 'duty-book:102')).toBe(false);

        const radioResults = engine.search('broken radio').items;
        const selfHidden = radioResults.find(item => item.id === 'duty-book:103');
        expect(selfHidden?.hidden).toBe(true);
        expect(selfHidden?.href).toBe('/schedule/2026/duty-book?team=crew-care&incident=103');
        expect(selfHidden?.teamColourDark).toBeTruthy();
    });

    it('includes the ticket shortcut server-side and reflects it in the ETag', async () => {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        const eventState = buildTestEventState({
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: false } ],
            volunteers: [
                { id: 10, name: 'Ticket Holder', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        });

        Cache.getInstance('ScheduleEventTickets').set(
            { eventId: 7, type: 'volunteer-ticket', userId: 10 }, null);

        const withoutTicket = await new SearchIndexBuilder(createContext({
            eventState,
            integrations: { weeztixEventId: 'evt-7' },
            tickets: { provider: 'Weeztix' },
            userId: 10,
        })).build();
        expect(withoutTicket.payload?.shortcuts.some(([ segment ]) => segment === '/ticket'))
            .toBe(false);

        Cache.getInstance('ScheduleEventTickets').set(
            { eventId: 7, type: 'volunteer-ticket', userId: 10 },
            { barcode: 'ANIME-1234', orderNumber: 'ORD-1' });

        const withTicket = await new SearchIndexBuilder(createContext({
            eventState,
            integrations: { weeztixEventId: 'evt-7' },
            tickets: { provider: 'Weeztix' },
            userId: 10,
        })).build();
        expect(withTicket.payload?.shortcuts.some(([ segment ]) => segment === '/ticket'))
            .toBe(true);
        expect(withTicket.etag).not.toBe(withoutTicket.etag);
    });

    it('matches volunteer subtitles, multi-token name and role queries, and boosted FAQ answers',
        async () =>
    {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, [
            {
                id: 1,
                icon: 'Info',
                limited: false,
                roles: [],
                teams: [],
                title: 'General Info',
                questions: [
                    {
                        id: 'cloakroom-price',
                        question: 'What are the storage rules?',
                        answer: 'The cloakroom is €2 per item near the East Wing.',
                    },
                ],
            },
        ]);

        const eventState = buildTestEventState({
            areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities: [
                {
                    id: 600,
                    title: 'Senior Briefing',
                    type: kActivityType.Program,
                    visible: true,
                },
                {
                    id: 601,
                    title: 'Cool Looking Art Room',
                    type: kActivityType.Program,
                    visible: true,
                },
            ],
            timeslots: [
                { id: 1, activityId: 600, locationId: 10, startMs: t14, endMs: t16 },
                { id: 2, activityId: 601, locationId: 10, startMs: t14, endMs: t16 },
            ],
            teams: [ { id: 1, slug: 'crew', name: 'Crew', enableDutyBook: false } ],
            volunteers: [
                { id: 10, name: 'Daan Bakker', participations: [ { teamId: 1, roleId: 2 } ] },
                { id: 11, name: 'Lotte Visser', participations: [ { teamId: 1, roleId: 1 } ] },
            ],
        });

        const { payload } = await new SearchIndexBuilder(
            createContext({ eventState, userId: 10 })).build();
        const engine = new SearchEngine(payload!, '2026');

        const seniorResults = engine.search('senior', { nowMs: t12 }).items;
        expect(seniorResults[0]?.label).toBe('Senior Briefing');
        const daanResult = seniorResults.find(item => item.id === 'volunteer:10');
        expect(daanResult?.matchSource).toBe('subtitle');
        expect(daanResult?.subtitle).toBe('Senior');
        expect(seniorResults.some(item => item.id === 'volunteer:11')).toBe(false);

        const combinedResults = engine.search('daan senior').items;
        expect(combinedResults[0]?.id).toBe('volunteer:10');
        expect(combinedResults[0]?.matchSource).toBe('subtitle');

        const cloakroomResults = engine.search('cloakroom').items;
        const faqMatch = cloakroomResults.find(item => item.id === 'knowledge:1:cloakroom-price');
        expect(faqMatch?.matchSource).toBe('answer');
        expect(faqMatch?.subtitle).toContain('cloakroom');
        expect(cloakroomResults[0]?.id).toBe('knowledge:1:cloakroom-price');
    });

    it('caps inline results at 5 by default and exposes totalCount for expansion', async () => {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        const activities = Array.from({ length: 18 }, (_, index) => ({
            id: 700 + index,
            title: `Cosplay Workshop ${index + 1}`,
            type: kActivityType.Program,
            visible: true,
        }));
        const timeslots = activities.map((activity, index) => ({
            id: 100 + index,
            activityId: activity.id,
            locationId: 10,
            startMs: t14,
            endMs: t16,
        }));
        const eventState = buildTestEventState({
            areas: [ { id: 1, name: 'Main Building', type: kActivityType.Program } ],
            locations: [ { id: 10, areaId: 1, name: 'Main Hall', type: kActivityType.Program } ],
            activities,
            timeslots,
        });

        const defaultBuild = await new SearchIndexBuilder(
            createContext({ eventState, userId: 10 })).build();
        expect(defaultBuild.payload?.config.limit).toBe(5);

        const engine = new SearchEngine(defaultBuild.payload!, '2026');
        const initial = engine.search('cosplay');
        expect(initial.items).toHaveLength(5);
        expect(initial.totalCount).toBe(18);

        const expanded = engine.search('cosplay', { limit: 20 });
        expect(expanded.items).toHaveLength(18);
        expect(expanded.totalCount).toBe(18);

        const capped = engine.search('cosplay', { limit: 3 });
        expect(capped.items).toHaveLength(3);
        expect(capped.totalCount).toBe(18);
    });
});
