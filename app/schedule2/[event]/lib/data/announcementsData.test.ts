// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type OverviewAnnouncement, selectVolunteerAnnouncements } from './announcementsData';

describe('selectVolunteerAnnouncements', () => {
    const kAll: OverviewAnnouncement[] = [
        {
            message: 'Dinner setup starts at 17:30.',
            teamColour: '#1976d2',
            teamId: 2,
            teamName: 'Hospitality',
            updatedAtMs: 1_000,
        },
        {
            message: 'Radio channel moved to Ch. 4.',
            teamColour: '#2e7d32',
            teamId: 1,
            teamName: 'Stewards',
            updatedAtMs: 2_000,
        },
        {
            message: 'Load-in begins at 08:00.',
            teamColour: '#7b1fa2',
            teamId: 3,
            teamName: 'Tech',
            updatedAtMs: 3_000,
        },
    ];

    it('hides team headers for single-team volunteers', () => {
        const result = selectVolunteerAnnouncements(kAll, new Set([ 1 ]));

        expect(result).toEqual({
            announcements: [ kAll[1] ],
            latestUpdatedAtMs: 2_000,
            showTeamHeaders: false,
        });
    });

    it('shows team headers and sorts newest-first for multi-team volunteers', () => {
        const result = selectVolunteerAnnouncements(kAll, new Set([ 1, 2 ]));

        expect(result).toEqual({
            announcements: [ kAll[1], kAll[0] ],
            latestUpdatedAtMs: 2_000,
            showTeamHeaders: true,
        });
    });

    it('returns undefined when none of the volunteer teams have an announcement', () => {
        expect(selectVolunteerAnnouncements(kAll, new Set([ 99 ]))).toBeUndefined();
        expect(selectVolunteerAnnouncements(kAll, new Set())).toBeUndefined();
    });
});
