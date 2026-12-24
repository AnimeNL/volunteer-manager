// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { AccessControl } from '@lib/auth/access';
import { buildTestEventState } from '@lib/test/eventState';
import { useMockConnection } from '@lib/database/ConnectionMock';

import EventlessHelpRequestPageWithId from './page';

class RedirectSignal extends Error {
    readonly url: string;

    constructor(url: string) {
        super(`Redirect to ${url}`);
        this.url = url;
    }
}

class UnauthorizedSignal extends Error {
    constructor() {
        super('Unauthorized');
    }
}

const mockDetermineEnvironment = vi.fn();
const mockGetAuthenticationContext = vi.fn();
const mockGetEventState = vi.fn();
const mockGetTeam = vi.fn();

vi.mock('next/navigation', () => ({
    redirect: (url: string) => {
        throw new RedirectSignal(url);
    },
    unauthorized: () => {
        throw new UnauthorizedSignal();
    },
}));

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

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        getTeam: (...args: unknown[]) => mockGetTeam(...args),
    };
});

async function resolveOutcome(id: string): Promise<'unauthorized' | string> {
    try {
        await EventlessHelpRequestPageWithId({
            params: Promise.resolve({ id }),
            searchParams: Promise.resolve({}),
        });
    } catch (error) {
        if (error instanceof UnauthorizedSignal)
            return 'unauthorized';
        if (error instanceof RedirectSignal)
            return error.url;
        throw error;
    }
    throw new Error('Expected redirect() or unauthorized() to be called.');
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

    it('preserves sign-in URLs, blocks leaks, and resolves multi-team hosts deterministically', async () => {
        // 1. Signed-out caller receives unauthorized() (preserves URL)
        mockGetAuthenticationContext.mockResolvedValueOnce({
            access: new AccessControl({}),
            user: undefined,
        });
        expect(await resolveOutcome('77')).toBe('unauthorized');

        // 2. Missing request redirects to /
        mockGetAuthenticationContext.mockResolvedValueOnce({
            access: new AccessControl({ grants: [ { event: '2026', permission: 'event.help-requests' } ] }),
            user: { id: 10 },
        });
        mockConnection.expect('selectOneRow', () => undefined);
        expect(await resolveOutcome('77')).toBe('/');

        // 3. Unauthorized caller redirects to /
        mockGetAuthenticationContext.mockResolvedValueOnce({
            access: new AccessControl({}),
            user: { id: 10 },
        });
        mockConnection.expect('selectOneRow', () => ({ event: '2026' }));
        expect(await resolveOutcome('77')).toBe('/');

        // 4. Multi-team lead already on one of their team domains stays relative (single hop)
        mockGetAuthenticationContext.mockResolvedValueOnce({
            access: new AccessControl({ grants: [ { event: '2026', permission: 'event.help-requests' } ] }),
            user: { id: 10 },
        });
        mockDetermineEnvironment.mockResolvedValueOnce({ domain: 'beta.animecon.nl' });
        mockConnection.expect('selectOneRow', () => ({ event: '2026' }));
        expect(await resolveOutcome('77')).toBe('/schedule/2026/help-requests?request=77');

        // 5. Multi-team lead on another domain bounces deterministically to lowest teamId
        mockGetAuthenticationContext.mockResolvedValueOnce({
            access: new AccessControl({ grants: [ { event: '2026', permission: 'event.help-requests' } ] }),
            user: { id: 10 },
        });
        mockDetermineEnvironment.mockResolvedValueOnce({ domain: 'animecon.team' });
        mockConnection.expect('selectOneRow', () => ({ event: '2026' }));
        expect(await resolveOutcome('77'))
            .toBe('https://alpha.animecon.nl/schedule/2026/help-requests?request=77');
    });
});
