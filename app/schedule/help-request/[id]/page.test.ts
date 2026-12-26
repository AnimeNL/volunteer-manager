// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { buildTestEventState } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import EventlessHelpRequestPageWithId from './page';

const mockDetermineEnvironment = vi.fn();
const mockGetAuthenticationContext = vi.fn();
const mockGetEventState = vi.fn();
const mockGetTeam = vi.fn();

vi.mock('@lib/Environment', () => ({
    determineEnvironment: (...args: unknown[]) => mockDetermineEnvironment(...args),
}));

vi.mock('@lib/auth', () => ({
    getAuthenticationContext: (...args: unknown[]) => mockGetAuthenticationContext(...args),
}));

vi.mock('@lib/event', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/event')>();
    return {
        ...actual,
        getEventState: (...args: unknown[]) => mockGetEventState(...args),
    };
});

vi.mock('@lib/cache/getTeam', () => ({
    getTeam: (...args: unknown[]) => mockGetTeam(...args),
}));

function callPage(id: string) {
    return EventlessHelpRequestPageWithId({
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve({}),
    });
}

function mockAuth(canHelpRequests: boolean, userId: number | null = 10) {
    mockGetAuthenticationContext.mockResolvedValueOnce({
        access: new AccessControl({
            grants: canHelpRequests ? [ { event: '2026', permission: 'event.help-requests' } ] : [],
        }),
        user: userId !== null ? { id: userId } : undefined,
    });
}

describe('EventlessHelpRequestPageWithId', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        vi.clearAllMocks();
        mockGetEventState.mockResolvedValue(buildTestEventState({
            teams: [
                { id: 1, slug: 'alpha', name: 'Alpha' },
                { id: 2, slug: 'beta', name: 'Beta' },
            ],
            volunteers: [
                { id: 10, participations: [
                    { teamId: 2, roleId: 1 },
                    { teamId: 1, roleId: 1 },
                ] },
            ],
        }));
        mockGetTeam.mockImplementation(async (teamId: number) => ({
            domain: teamId === 1 ? 'alpha.animecon.nl' : 'beta.animecon.nl',
            id: teamId,
        }));
    });

    it.each([
        [ 'signed-out caller', false, null, undefined, undefined, 'NEXT_HTTP_ERROR_FALLBACK;401' ],
        [ 'missing request', true, 10, null, undefined, 'NEXT_REDIRECT;replace;/;307;' ],
        [ 'unauthorised caller', false, 10, { event: '2026' }, undefined,
            'NEXT_REDIRECT;replace;/;307;' ],
        [ 'matching team domain', true, 10, { event: '2026' }, 'beta.animecon.nl',
            'NEXT_REDIRECT;replace;/schedule/2026/help-requests?request=77;307;' ],
        [ 'other domain redirect', true, 10, { event: '2026' }, 'animecon.team',
            'NEXT_REDIRECT;replace;https://alpha.animecon.nl/schedule/2026/help-requests?request=77;307;' ],
    ] as const)('handles %s', async (_, canHelp, userId, row, domain, expected) => {
        mockAuth(canHelp, userId);
        if (row !== undefined)
            mockConnection.expect('selectOneRow', () => row ?? undefined);
        if (domain)
            mockDetermineEnvironment.mockResolvedValueOnce({ domain });

        await expect(callPage('77')).rejects.toThrow(expected);
    });
});
