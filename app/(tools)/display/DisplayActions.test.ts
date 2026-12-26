// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { buildTestEventState, ms } from '@lib/test/eventState';
import { setMockHeaders } from '@lib/test/nextMocks';
import { useMockConnection } from '@lib/database/ConnectionMock';

import type { DisplayConfiguration } from './DisplayActions';
import { getDisplayContext } from './DisplayActions';

import { kActivityType } from '@lib/database';

const mockGetAuthenticationContext = vi.fn();
const mockGetDisplayId = vi.fn();
const mockGetEventState = vi.fn();
const mockReadDryRun = vi.fn();
const mockReadSettings = vi.fn();

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();
    return {
        ...actual,
        getAuthenticationContext: (...args: unknown[]) => mockGetAuthenticationContext(...args),
        getDisplayId: (...args: unknown[]) => mockGetDisplayId(...args),
        setDisplayId: vi.fn(),
    };
});

vi.mock('@lib/event', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/event')>();
    return {
        ...actual,
        getEventState: (...args: unknown[]) => mockGetEventState(...args),
    };
});

vi.mock('@lib/DryRun', () => ({
    readScheduleDryRunState: (...args: unknown[]) => mockReadDryRun(...args),
}));

vi.mock('@lib/Settings', () => ({
    readSettings: (...args: unknown[]) => mockReadSettings(...args),
}));

describe('DisplayActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(new Date(ms('2026-06-13T10:00:00+02:00')));

        setMockHeaders({ 'x-forwarded-for': '203.0.113.10' });
        mockGetAuthenticationContext.mockResolvedValue(buildAuthenticationContext());
        mockGetDisplayId.mockResolvedValue(12);
        mockReadDryRun.mockResolvedValue({ enabled: false, offsetSeconds: 0 });
        mockReadSettings.mockResolvedValue({
            'display-check-in-rate-seconds': 300,
            'display-confirm-volume-change': false,
            'display-request-advice': false,
            'display-request-help': true,
            'display-time-offset-seconds': 0,
            'schedule-del-a-rie-advies': false,
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    function expectDisplayConfiguration(locationId: number) {
        mockConnection.expect('update', () => 1);
        mockConnection.expect('selectOneRow', () => ({
            identifier: 'ABCD',
            label: 'Main Hall Display',
            locked: false,
            timezone: 'Europe/Amsterdam',
            eventId: 7,
            eventStart: '2026-06-12T12:00:00+02:00',
            eventEnd: '2026-06-14T18:00:00+02:00',
            locationId,
        }));
    }

    it('deduplicates multi-team volunteers by matching the shift teamId', async () => {
        expectDisplayConfiguration(/* locationId= */ 50);

        mockGetEventState.mockResolvedValue(buildTestEventState({
            areas: [
                { id: 1, name: 'Ground Floor', type: kActivityType.Program },
            ],
            locations: [
                { id: 50, areaId: 1, name: 'Main Stage', type: kActivityType.Program },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew', title: 'Crew' },
                { id: 2, slug: 'stewards', name: 'Stewards', title: 'Stewards' },
            ],
            roles: [
                { id: 1, name: 'Volunteer', order: 1, isLeader: false },
                { id: 2, name: 'Senior', order: 2, isLeader: true },
            ],
            volunteers: [
                {
                    id: 100,
                    name: 'Sara Visser',
                    firstName: 'Sara',
                    displayName: 'Sara V.',
                    avatar: '/blob/avatar100.png',
                    participations: [
                        { teamId: 1, roleId: 1 },
                        { teamId: 2, roleId: 2 },
                    ],
                },
            ],
            shifts: [
                { id: 201, teamId: 1, name: 'Main Stage Crew', locationId: 50 },
            ],
            assignments: [
                {
                    id: 301,
                    shiftId: 201,
                    userId: 100,
                    startMs: ms('2026-06-13T09:30:00+02:00'),
                    endMs: ms('2026-06-13T11:30:00+02:00'),
                },
            ],
        }));

        const result = await getDisplayContext();
        expect(result.success).toBe(true);
        if (!result.success)
            return;

        const context = result.context as DisplayConfiguration;
        expect(context.schedule.active).toEqual([
            {
                id: 301,
                start: Math.round(ms('2026-06-13T09:30:00+02:00') / 1000),
                end: Math.round(ms('2026-06-13T11:30:00+02:00') / 1000),
                name: 'Sara V.',
                avatar: '/blob/avatar100.png',
                team: 'Crew',
                role: 'Volunteer',
            },
        ]);
        expect(context.device.color).toBe('#00ff00');
    });

    it('matches shifts via linked activity timeslots and honours Dry Run time + nextUpdate',
        async () =>
    {
        // System time is 10:00; Dry Run shifts the display clock forward by 2 hours to 12:00.
        mockReadDryRun.mockResolvedValue({ enabled: true, offsetSeconds: 2 * 3600 });
        expectDisplayConfiguration(/* locationId= */ 51);

        mockGetEventState.mockResolvedValue(buildTestEventState({
            areas: [
                { id: 1, name: 'Ground Floor', type: kActivityType.Program },
            ],
            locations: [
                { id: 50, areaId: 1, name: 'Main Stage', type: kActivityType.Program },
                { id: 51, areaId: 1, name: 'Workshop Room', type: kActivityType.Program },
            ],
            activities: [
                { id: 77, title: 'Origami', type: kActivityType.Program, visible: true },
            ],
            timeslots: [
                {
                    id: 901,
                    activityId: 77,
                    locationId: 50,
                    startMs: ms('2026-06-13T10:00:00+02:00'),
                    endMs: ms('2026-06-13T11:00:00+02:00'),
                },
                {
                    id: 902,
                    activityId: 77,
                    locationId: 51,
                    startMs: ms('2026-06-13T12:01:00+02:00'),
                    endMs: ms('2026-06-13T13:00:00+02:00'),
                },
            ],
            teams: [
                { id: 1, slug: 'crew', name: 'Crew', title: 'Crew' },
            ],
            volunteers: [
                {
                    id: 100,
                    name: 'Sara Visser',
                    firstName: 'Sara',
                    participations: [ { teamId: 1, roleId: 1 } ],
                },
            ],
            shifts: [
                // Linked only via activityId (shift.locationId resolves to 50, timeslot 902 is 51).
                { id: 201, teamId: 1, name: 'Origami Support', activityId: 77 },
                // Unrelated shift at location 50 with no activity link to 51.
                { id: 202, teamId: 1, name: 'Stage Doors', locationId: 50 },
            ],
            assignments: [
                {
                    id: 301,
                    shiftId: 201,
                    userId: 100,
                    startMs: ms('2026-06-13T12:01:00+02:00'),
                    endMs: ms('2026-06-13T13:00:00+02:00'),
                },
                {
                    id: 302,
                    shiftId: 202,
                    userId: 100,
                    startMs: ms('2026-06-13T12:00:30+02:00'),
                    endMs: ms('2026-06-13T13:00:00+02:00'),
                },
            ],
        }));

        const result = await getDisplayContext();
        expect(result.success).toBe(true);
        if (!result.success)
            return;

        const context = result.context as DisplayConfiguration;
        expect(context.config.timeOffset).toBe(2 * 3600);
        // At 12:00, assignment 301 (starting at 12:01) is future and pulls updateFrequencyMs to 60s.
        expect(context.config.updateFrequencyMs).toBe(60 * 1000);
        expect(context.schedule.future.map(shift => shift.id)).toEqual([ 301 ]);
    });
});
