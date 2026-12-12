// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { EventState } from '@lib/event/EventState';
import { ProgramIndex } from '@lib/event/ProgramIndex';
import { SetRecordErrorLogDeferDelegate } from '@lib/ErrorLog';
import { ShiftIndex } from '@lib/event/ShiftIndex';
import { VolunteerAccess } from '../lib/access/VolunteerAccess';
import { VolunteerIndex } from '@lib/event/VolunteerIndex';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

const mockGetEventState = vi.fn();
const mockGetVolunteerAccess = vi.fn();
const mockInvalidateCache = vi.fn();
const mockLogRecord = vi.fn();
const mockRequireAuth = vi.fn();

vi.mock('next/headers', () => ({
    headers: async () => new Headers(),
}));

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        invalidateCache: (...args: unknown[]) => mockInvalidateCache(...args),
    };
});

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();
    const context = buildAuthenticationContext({
        user: {
            id: 42,
            firstName: 'Lead',
            lastName: 'Volunteer',
            name: 'Lead Volunteer',
            nameOrFirstName: 'Lead',
            username: 'lead@animecon.nl',
        },
    });

    return {
        ...actual,
        getAuthenticationContext: async () => context,
    };
});

vi.mock('../lib/access', () => ({
    requireScheduleAccess: async (...args: unknown[]) => {
        const result = await mockRequireAuth(...args);
        const [ eventState, volunteers ] = await Promise.all([
            mockGetEventState(result.event),
            mockGetVolunteerAccess(result),
        ]);
        return {
            ...result,
            eventState,
            volunteers,
        };
    },
}));

vi.mock('@lib/log', () => ({
    LogBuilder: {
        for: () => {
            const builder = {
                withCondition: () => builder,
                withInitiatorUser: () => builder,
                withAffectedUser: () => builder,
                record: (...args: unknown[]) => mockLogRecord(...args),
            };
            return builder;
        },
    },
}));

describe('VolunteerNotesActions', () => {
    const mockConnection = useMockConnection();

    const kTeams = [
        { id: 1, slug: 'crew', title: 'Crew' },
        { id: 3, slug: 'stewards', title: 'Stewards' },
    ];

    function setupAccess(editableTeamSlugs: string[]) {
        const access = new AccessControl({
            grants: editableTeamSlugs.map(team => ({
                permission: 'volunteers.participation',
                operation: 'update',
                event: '2026',
                team,
            })),
        });

        mockRequireAuth.mockResolvedValue({
            access,
            event: { id: 7, shortName: 'AnimeCon 2026', slug: '2026' },
            user: { id: 42 },
        });

        const timeZone = 'Europe/Amsterdam';
        const program = new ProgramIndex({ areas: [], locations: [], activities: [], timeslots: [] });
        const shifts = new ShiftIndex({ shifts: [] }, { assignments: [] }, program);
        const volunteers = new VolunteerIndex(
            {
                teams: kTeams.map(team => ({
                    ...team,
                    name: team.title,
                    colourLight: '#000000',
                    colourDark: '#000000',
                    enableDutyBook: false,
                    enableScheduling: true,
                })),
                roles: [ { id: 1, name: 'Volunteer', order: 0, isLeader: false } ],
            },
            {
                volunteers: [
                    {
                        id: 20,
                        name: 'Volunteer 20',
                        firstName: 'Volunteer',
                        participations: [
                            { teamId: 1, roleId: 1 },
                            { teamId: 3, roleId: 1 },
                        ],
                        availability: { exceptions: [], requestedTimeslotIds: [] },
                    },
                ],
            },
            {
                startTime: Temporal.ZonedDateTime.from(`2026-06-12T12:00:00+02:00[${timeZone}]`),
                endTime: Temporal.ZonedDateTime.from(`2026-06-14T18:00:00+02:00[${timeZone}]`),
                timeZone,
                boundaryHours: { beforeStart: 0, afterEnd: 0 },
            },
            program,
            shifts);

        const eventState = new EventState({
            eventId: 7,
            eventSlug: '2026',
            timeZone,
            program,
            shifts,
            volunteers,
        });

        mockGetEventState.mockResolvedValue(eventState);
        mockGetVolunteerAccess.mockResolvedValue(new VolunteerAccess(eventState, 42, access));
    }

    beforeAll(() => {
        SetRecordErrorLogDeferDelegate(async () => {});
    });

    beforeEach(() => {
        mockGetEventState.mockReset();
        mockGetVolunteerAccess.mockReset();
        mockInvalidateCache.mockReset();
        mockLogRecord.mockReset();
        mockRequireAuth.mockReset();
    });

    it('updates multiple teams, trims/clears blank notes, and invalidates cache once', async () => {
        setupAccess([ 'crew', 'stewards' ]);

        const executedParams: unknown[][] = [];
        mockConnection.expect('beginTransaction', () => undefined);
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('update', (_query, params) => {
            executedParams.push(params);
            return 1;
        });
        mockConnection.expect('commit', () => undefined);

        const result = await updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: '  Has venue keys  ' },
                { team: 'stewards', notes: '   ' },
            ],
        });

        expect(result).toEqual({ success: true });
        expect(mockRequireAuth).toHaveBeenCalledTimes(1);
        expect(executedParams[0]).toContain('Has venue keys');
        expect(executedParams[1]).toContain(null);
        expect(mockInvalidateCache).toHaveBeenCalledTimes(1);
        expect(mockInvalidateCache).toHaveBeenCalledWith(
            'event.volunteer', { eventId: 7, userId: 20 });
        expect(mockLogRecord).toHaveBeenCalledTimes(2);
    });

    it('performs no database writes if any target team fails authorization', async () => {
        setupAccess([ 'crew' ]);

        await expect(updateVolunteerNotesAction({
            event: '2026',
            userId: 20,
            updates: [
                { team: 'crew', notes: 'Allowed' },
                { team: 'stewards', notes: 'Denied' },
            ],
        })).rejects.toThrow(/403/);

        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockLogRecord).not.toHaveBeenCalled();
    });
});
