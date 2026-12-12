// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTeam } from '@lib/event';

/**
 * Single team-scoped announcement active for an event.
 */
interface OverviewAnnouncement {
    message: string;
    teamColour: string;
    teamId: number;
    teamName: string;
    updatedAtMs?: number;
}

/**
 * Resolved announcements payload for the signed-in volunteer on the overview page.
 */
export interface OverviewAnnouncementsData {
    announcements: OverviewAnnouncement[];
    latestUpdatedAtMs?: number;
    showTeamHeaders: boolean;
}

/**
 * Filters `teams` to those belonging to `volunteerTeamIds` with a non-empty announcement, sorted
 * newest-first (with alphabetical team name as a deterministic tie-breaker).
 */
export function selectVolunteerAnnouncements(
    teams: readonly EventTeam[],
    volunteerTeamIds: ReadonlySet<number>): OverviewAnnouncementsData | undefined
{
    if (!volunteerTeamIds.size)
        return undefined;

    const matching: OverviewAnnouncement[] = [];
    for (const team of teams) {
        if (!volunteerTeamIds.has(team.id))
            continue;

        const message = team.announcement?.trim();
        if (!message)
            continue;

        matching.push({
            message,
            teamColour: team.colourLight,
            teamId: team.id,
            teamName: team.name,
            updatedAtMs: team.announcementUpdatedMs,
        });
    }

    if (!matching.length)
        return undefined;

    matching.sort((a, b) => {
        const timeDiff = (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
        if (timeDiff !== 0)
            return timeDiff;

        return a.teamName.localeCompare(b.teamName);
    });

    return {
        announcements: matching,
        latestUpdatedAtMs: matching[0].updatedAtMs,
        showTeamHeaders: volunteerTeamIds.size > 1,
    };
}
