// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventState } from '@lib/event';
import type { ScheduleAccessContext } from '../lib/access';
import { AccessControl } from '@lib/auth/access';
import { Cache } from '@lib/cache';
import { VolunteerAccess } from '../lib/access';
import { buildScheduleSearchIndex } from './searchIndex';
import { buildTestEvent, buildTestEventState, ms } from '@lib/test/eventState';

import { kActivityType, kVendorTeam } from '@lib/database/Types';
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
    });

    return {
        access,
        currentTime: Temporal.ZonedDateTime.from('2026-06-13T13:00:00+02:00[Europe/Amsterdam]'),
        event,
        eventState: params.eventState,
        events: new Map(),
        hasTimeOffset: false,
        user: { id: params.userId, name: 'Test Viewer' } as ScheduleAccessContext['user'],
        volunteers: new VolunteerAccess(params.eventState, params.userId, access, event.slug),
    };
}

describe('buildScheduleSearchIndex', () => {
    const t12 = ms('2026-06-13T12:00:00+02:00');
    const t14 = ms('2026-06-13T14:00:00+02:00');
    const t16 = ms('2026-06-13T16:00:00+02:00');

    afterEach(() => {
        Cache.getInstance('Settings').clear();
        Cache.getInstance('VolunteerPortal').clear();
    });

    it('enforces volunteer, shift, synthetic activity, and FAQ visibility boundaries', async () => {
        seedSettings({ scanner: true });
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

        const { payload } = await buildScheduleSearchIndex(
            createContext({ eventState, userId: 10 }));

        expect(payload).toBeDefined();
        expect(payload!.volunteers).toEqual([
            [ 20, 'Alice Multi', 'Crew' ],
            [ 10, 'Viewer Care', 'Crew Care' ],
        ]);
        expect(payload!.teams).toEqual([
            [ 'crew', 'Crew', 1, '#1976d2', 0 ],
            [ 'crew-care', 'Crew Care', 1, '#1976d2', 0 ],
        ]);
        expect(payload!.locations).toEqual([
            [ 10, 'Main Hall', 'Main Building', 500 ],
            [ 11, 'Stage 2', 'Main Building' ],
        ]);
        expect(payload!.activities.map(([ id, title ]) => [ id, title ])).toEqual([
            [ 500, 'Opening Ceremony' ],
            [ 501, 'Cosplay Contest' ],
            [ 502, 'Soundcheck' ],
            [ kInternalActivityOffset + 52, 'Lounge Support' ],
        ]);
        expect(payload!.shifts).toEqual([
            [ 500, 'Opening Crowd Control', 'Crew', '#1976d2' ],
        ]);
        expect(payload!.knowledgeCategories).toEqual([ [ 1, 'General Info', 'Info', 0 ] ]);
        expect(payload!.knowledgeQuestions).toEqual([
            [ 1, 'radio', 'What are the radio channels?', 'General Info', 0,
                'Channels Use Channel 2 or check Guide.' ],
        ]);
        expect(payload!.shortcuts.map(([ segment ]) => segment)).toEqual([
            '/schedule',
            '/scanner',
            '/duty-book/crew-care',
            '/feedback',
        ]);
    });

    it('projects single-team role subtitles, permission-gated shortcuts, and ETags', async () => {
        seedSettings();
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'hotels' }, [
            {
                checkIn: Temporal.PlainDate.from('2026-06-12'),
                checkOut: Temporal.PlainDate.from('2026-06-14'),
                firstUserId: 10,
                hotelName: 'Hotel',
                id: 1,
                roomName: '101',
            },
        ]);
        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'vendors' }, [
            {
                end: Temporal.ZonedDateTime.from('2026-06-13T16:00:00+02:00[Europe/Amsterdam]'),
                firstName: 'Sam',
                id: 1,
                lastName: 'Medic',
                start: Temporal.ZonedDateTime.from('2026-06-13T10:00:00+02:00[Europe/Amsterdam]'),
                type: kVendorTeam.FirstAid,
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
        const first = await buildScheduleSearchIndex(context);
        expect(first.payload?.teams).toEqual([ [ 'crew', 'Crew', 2, '#1976d2', 1 ] ]);
        expect(first.payload?.volunteers).toEqual([
            [ 11, 'Colleague', 'Volunteer' ],
            [ 10, 'Viewer Solo', 'Senior' ],
        ]);
        expect(first.payload?.shortcuts.map(([ segment ]) => segment)).toEqual([
            '/schedule',
            '/hotel',
            '/vendors/first-aid',
            '/help-requests',
            '/feedback',
        ]);

        const cached = await buildScheduleSearchIndex(context, { ifNoneMatch: `W/${first.etag}` });
        expect(cached.etag).toBe(first.etag);
        expect(cached.payload).toBeUndefined();

        const otherViewer = await buildScheduleSearchIndex(
            createContext({ access, enableHotel: true, eventState, userId: 11 }));
        expect(otherViewer.etag).not.toBe(first.etag);

        Cache.getInstance('VolunteerPortal').set({ eventId: 7, type: 'knowledge' }, []);
        const afterKnowledgeUpdate = await buildScheduleSearchIndex(context);
        expect(afterKnowledgeUpdate.etag).not.toBe(first.etag);
    });
});
