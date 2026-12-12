// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTeam } from '@lib/event';
import { selectVolunteerAnnouncements } from './overviewAnnouncementsData';

function makeTeam(
    overrides: Partial<EventTeam> & Pick<EventTeam, 'id' | 'name' | 'colourLight'>): EventTeam
{
    return {
        slug: overrides.name.toLowerCase(),
        title: overrides.name,
        colourDark: overrides.colourLight,
        enableDutyBook: true,
        enableScheduling: true,
        ...overrides,
    };
}

describe('selectVolunteerAnnouncements', () => {
    const kTeams: EventTeam[] = [
        makeTeam({
            announcement: 'Dinner setup starts at 17:30.',
            announcementUpdatedMs: 1_000,
            colourLight: '#1976d2',
            id: 2,
            name: 'Hospitality',
        }),
        makeTeam({
            announcement: 'Radio channel moved to Ch. 4.',
            announcementUpdatedMs: 2_000,
            colourLight: '#2e7d32',
            id: 1,
            name: 'Stewards',
        }),
        makeTeam({
            announcement: 'Load-in begins at 08:00.',
            announcementUpdatedMs: 3_000,
            colourLight: '#7b1fa2',
            id: 3,
            name: 'Tech',
        }),
        makeTeam({
            announcement: '   ',
            announcementUpdatedMs: 4_000,
            colourLight: '#000000',
            id: 4,
            name: 'Blank',
        }),
    ];

    it('hides team headers for single-team volunteers', () => {
        const result = selectVolunteerAnnouncements(kTeams, new Set([ 1 ]));

        expect(result).toEqual({
            announcements: [
                {
                    message: 'Radio channel moved to Ch. 4.',
                    teamColour: '#2e7d32',
                    teamId: 1,
                    teamName: 'Stewards',
                    updatedAtMs: 2_000,
                },
            ],
            latestUpdatedAtMs: 2_000,
            showTeamHeaders: false,
        });
    });

    it('shows team headers and sorts newest-first for multi-team volunteers', () => {
        const result = selectVolunteerAnnouncements(kTeams, new Set([ 1, 2 ]));

        expect(result).toEqual({
            announcements: [
                {
                    message: 'Radio channel moved to Ch. 4.',
                    teamColour: '#2e7d32',
                    teamId: 1,
                    teamName: 'Stewards',
                    updatedAtMs: 2_000,
                },
                {
                    message: 'Dinner setup starts at 17:30.',
                    teamColour: '#1976d2',
                    teamId: 2,
                    teamName: 'Hospitality',
                    updatedAtMs: 1_000,
                },
            ],
            latestUpdatedAtMs: 2_000,
            showTeamHeaders: true,
        });
    });

    it('returns undefined when none of the volunteer teams have an announcement', () => {
        expect(selectVolunteerAnnouncements(kTeams, new Set([ 4 ]))).toBeUndefined();
        expect(selectVolunteerAnnouncements(kTeams, new Set([ 99 ]))).toBeUndefined();
        expect(selectVolunteerAnnouncements(kTeams, new Set())).toBeUndefined();
    });
});
