// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';

import { muteUnseenShiftWarning } from './OverviewUnseenShiftsActions';

const mockMarkScheduleSeen = vi.fn();
const mockRequireScheduleAccess = vi.fn();

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();
    const context = buildAuthenticationContext({
        user: {
            id: 42,
            firstName: 'Sara',
            lastName: 'Visser',
            name: 'Sara Visser',
            nameOrFirstName: 'Sara',
            username: 'sara@animecon.nl',
        },
    });

    return {
        ...actual,
        getAuthenticationContext: async () => context,
    };
});

vi.mock('../lib/access', () => ({
    requireScheduleAccess: (...args: unknown[]) => mockRequireScheduleAccess(...args),
}));

vi.mock('../lib/scheduleLastSeen', () => ({
    markScheduleSeen: (...args: unknown[]) => mockMarkScheduleSeen(...args),
}));

describe('OverviewUnseenShiftsActions', () => {
    const kNow = Temporal.ZonedDateTime.from('2026-06-05T12:00:00Z[UTC]');

    beforeEach(() => {
        vi.clearAllMocks();
        mockMarkScheduleSeen.mockResolvedValue(undefined);
    });

    it('allows a team lead to mute warnings for a volunteer in their led team', async () => {
        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: kNow,
            eventState: {
                shifts: {
                    getAssignmentsForVolunteer: () => [],
                },
                volunteers: {
                    getVolunteer: (userId: number) => userId === 99
                        ? { participations: [ { teamId: 3 } ] }
                        : undefined,
                },
            },
            hasTimeOffset: false,
            volunteers: {
                isTeamLead: (teamId: number) => teamId === 3,
            },
        });

        const result = await muteUnseenShiftWarning({ event: '2026', userId: 99 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockMarkScheduleSeen).toHaveBeenCalledWith(
            99, kNow.epochMilliseconds, { dryRun: false });
    });

    it('isolates muted warnings during dry runs using the simulated clock', async () => {
        const simulatedFuture = Temporal.ZonedDateTime.from('2026-07-01T12:00:00Z[UTC]');
        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: simulatedFuture,
            eventState: {
                shifts: {
                    getAssignmentsForVolunteer: () => [],
                },
                volunteers: {
                    getVolunteer: (userId: number) => userId === 99
                        ? { participations: [ { teamId: 3 } ] }
                        : undefined,
                },
            },
            hasTimeOffset: true,
            volunteers: {
                isTeamLead: (teamId: number) => teamId === 3,
            },
        });

        const result = await muteUnseenShiftWarning({ event: '2026', userId: 99 });
        expect(result).toEqual({ close: true, refresh: true, success: true });
        expect(mockMarkScheduleSeen).toHaveBeenCalledWith(
            99, simulatedFuture.epochMilliseconds, { dryRun: true });
    });

    it('rejects muting when the caller is not a lead for the volunteer team', async () => {
        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: kNow,
            eventState: {
                shifts: {
                    getAssignmentsForVolunteer: () => [ { teamId: 5 } ],
                },
                volunteers: {
                    getVolunteer: () => ({ participations: [ { teamId: 5 } ] }),
                },
            },
            volunteers: {
                isTeamLead: (teamId: number) => teamId === 3,
            },
        });

        const result = await muteUnseenShiftWarning({ event: '2026', userId: 99 });
        expect(result).toEqual({
            success: false,
            error: 'You do not have permission to mute warnings for this volunteer.',
        });
        expect(mockMarkScheduleSeen).not.toHaveBeenCalled();
    });

    it('rejects muting when eventState is missing or volunteer is unknown', async () => {
        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: kNow,
            eventState: undefined,
            volunteers: {
                isTeamLead: () => true,
            },
        });

        const missingState = await muteUnseenShiftWarning({ event: '2026', userId: 99 });
        expect(missingState).toEqual({
            success: false,
            error: 'You do not have permission to mute warnings for this volunteer.',
        });
        expect(mockMarkScheduleSeen).not.toHaveBeenCalled();

        mockRequireScheduleAccess.mockResolvedValue({
            currentTime: kNow,
            eventState: {
                shifts: {
                    getAssignmentsForVolunteer: () => [],
                },
                volunteers: {
                    getVolunteer: () => undefined,
                },
            },
            volunteers: {
                isTeamLead: () => true,
            },
        });

        const unknownVolunteer = await muteUnseenShiftWarning({ event: '2026', userId: 123 });
        expect(unknownVolunteer).toEqual({
            success: false,
            error: 'You do not have permission to mute warnings for this volunteer.',
        });
        expect(mockMarkScheduleSeen).not.toHaveBeenCalled();
    });
});
