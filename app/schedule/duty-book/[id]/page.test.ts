// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { VolunteerAccess } from '../../[event]/lib/access';
import { buildTestEventState } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import EventlessDutyBookPageWithId from './page';

const mockGetAuthenticationContext = vi.fn();
const mockGetScheduleAccess = vi.fn();
const mockGetTeam = vi.fn();

vi.mock('@lib/auth', () => ({
    getAuthenticationContext: (...args: unknown[]) => mockGetAuthenticationContext(...args),
}));

vi.mock('../../[event]/lib/access', async importOriginal => {
    const actual = await importOriginal<typeof import('../../[event]/lib/access')>();
    return {
        ...actual,
        getScheduleAccess: (...args: unknown[]) => mockGetScheduleAccess(...args),
    };
});

vi.mock('@lib/cache/getTeam', () => ({
    getTeam: (...args: unknown[]) => mockGetTeam(...args),
}));

function buildAccess(options: {
    grants?: { event: string; permission: string; team: string }[];
    userId: number;
    userTeamId: number;
}) {
    const eventState = buildTestEventState({
        teams: [
            { id: 1, slug: 'stewards', name: 'Stewards', enableDutyBook: true },
            { id: 2, slug: 'crew', name: 'Crew', enableDutyBook: true },
        ],
        volunteers: [
            { id: options.userId, participations: [ { teamId: options.userTeamId, roleId: 1 } ] },
        ],
    });
    const access = new AccessControl({ grants: options.grants ?? [] });
    return {
        eventState,
        volunteers: new VolunteerAccess(eventState, options.userId, access, '2026'),
    };
}

function callPage(id: string) {
    return EventlessDutyBookPageWithId({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
    });
}

describe('EventlessDutyBookPageWithId', () => {
    const mockConnection = useMockConnection();
    const kTarget =
        'NEXT_REDIRECT;replace;https://stewards.animecon.nl/schedule/2026/duty-book?team=stewards&incident=42;307;';

    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAuthenticationContext.mockResolvedValue({ user: { id: 10 } });
        mockGetTeam.mockResolvedValue({ domain: 'stewards.animecon.nl', id: 1 });
    });

    it('redirects to / without leaking slugs for missing, unauthorized, closed-window, or hidden entries', async () => {
        // 1. Missing / deleted incident
        mockConnection.expect('selectOneRow', () => undefined);
        await expect(callPage('42')).rejects.toThrow('NEXT_REDIRECT;replace;/;307;');

        // 2. Unauthorized team member
        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 99, event: '2026', hidden: 0, teamId: 1,
        }));
        mockGetScheduleAccess.mockResolvedValueOnce(buildAccess({ userId: 10, userTeamId: 2 }));
        await expect(callPage('42')).rejects.toThrow('NEXT_REDIRECT;replace;/;307;');

        // 3. Closed portal availability window
        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 99, event: '2026', hidden: 0, teamId: 1,
        }));
        mockGetScheduleAccess.mockResolvedValueOnce(undefined);
        await expect(callPage('42')).rejects.toThrow('NEXT_REDIRECT;replace;/;307;');

        // 4. Hidden incident viewed by non-author regular member
        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 99, event: '2026', hidden: 1, teamId: 1,
        }));
        mockGetScheduleAccess.mockResolvedValueOnce(buildAccess({ userId: 10, userTeamId: 1 }));
        await expect(callPage('42')).rejects.toThrow('NEXT_REDIRECT;replace;/;307;');

        // 5. Authorized team member viewing visible incident
        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 99, event: '2026', hidden: 0, teamId: 1,
        }));
        mockGetScheduleAccess.mockResolvedValueOnce(buildAccess({ userId: 10, userTeamId: 1 }));
        await expect(callPage('42')).rejects.toThrow(kTarget);

        // 6. Lead with event.duty-book:read viewing hidden incident
        mockConnection.expect('selectOneRow', () => ({
            authorUserId: 99, event: '2026', hidden: 1, teamId: 1,
        }));
        mockGetScheduleAccess.mockResolvedValueOnce(buildAccess({
            grants: [ { event: '2026', permission: 'event.duty-book:read', team: 'stewards' } ],
            userId: 10,
            userTeamId: 2,
        }));
        await expect(callPage('42')).rejects.toThrow(kTarget);
    });
});
