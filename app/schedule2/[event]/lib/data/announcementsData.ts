// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { ScheduleAccessContext } from '../access';
import { Cache } from '@lib/cache';
import { getEventState } from '@lib/event';
import db, { tEventsTeams, tTeams } from '@lib/database';

/**
 * Single team-scoped announcement active for an event.
 */
export interface OverviewAnnouncement {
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
 * Builds the `VolunteerPortal` cache key for an event's active team announcements.
 */
function announcementsCacheKey(eventId: number) {
    return { eventId, type: 'team-announcements' as const };
}

/**
 * Invalidates the cached team announcements for `eventId` after an admin updates or clears one.
 */
export function invalidateTeamAnnouncementsCache(eventId: number): void {
    Cache.getInstance('VolunteerPortal').delete(announcementsCacheKey(eventId));
}

/**
 * Filters `allAnnouncements` to those belonging to `volunteerTeamIds`, sorted newest-first (with
 * alphabetical team name as a deterministic tie-breaker).
 */
export function selectVolunteerAnnouncements(
    allAnnouncements: readonly OverviewAnnouncement[],
    volunteerTeamIds: ReadonlySet<number>): OverviewAnnouncementsData | undefined
{
    if (!volunteerTeamIds.size)
        return undefined;

    const matching = allAnnouncements
        .filter(entry => volunteerTeamIds.has(entry.teamId))
        .sort((a, b) => {
            const timeDiff = (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0);
            if (timeDiff !== 0)
                return timeDiff;

            return a.teamName.localeCompare(b.teamName);
        });

    if (!matching.length)
        return undefined;

    let latestUpdatedAtMs: number | undefined;
    for (const entry of matching) {
        if (entry.updatedAtMs !== undefined &&
            (latestUpdatedAtMs === undefined || entry.updatedAtMs > latestUpdatedAtMs))
        {
            latestUpdatedAtMs = entry.updatedAtMs;
        }
    }

    return {
        announcements: matching,
        latestUpdatedAtMs,
        showTeamHeaders: volunteerTeamIds.size > 1,
    };
}

/**
 * Loads all active per-team announcements for `eventId`, backed by the `VolunteerPortal` cache.
 */
async function loadEventTeamAnnouncements(eventId: number): Promise<OverviewAnnouncement[]> {
    const cached = await Cache.getInstance('VolunteerPortal').getOrInsert<OverviewAnnouncement[]>(
        announcementsCacheKey(eventId),
        async () => {
            const rows = await db.selectFrom(tEventsTeams)
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tEventsTeams.teamId))
                        .and(tTeams.teamDeleted.isNull())
                .where(tEventsTeams.eventId.equals(eventId))
                    .and(tEventsTeams.enableTeam.equals(/* true= */ 1))
                    .and(tEventsTeams.teamAnnouncement.isNotNull())
                .select({
                    message: tEventsTeams.teamAnnouncement,
                    teamColour: tTeams.teamColourLightTheme,
                    teamId: tTeams.teamId,
                    teamName: tTeams.teamName,
                    updatedAt: tEventsTeams.teamAnnouncementUpdated,
                })
                .executeSelectMany();

            const announcements: OverviewAnnouncement[] = [];
            for (const row of rows) {
                const message = row.message?.trim();
                if (!message)
                    continue;

                announcements.push({
                    message,
                    teamColour: row.teamColour,
                    teamId: row.teamId,
                    teamName: row.teamName,
                    updatedAtMs: row.updatedAt?.epochMilliseconds,
                });
            }

            return announcements;
        });

    return cached ?? [];
}

/**
 * Resolves the active per-team announcements relevant to the signed-in volunteer on the overview
 * page. Returns `undefined` when none of the volunteer's teams have an active announcement.
 */
export async function getOverviewAnnouncements(
    context: ScheduleAccessContext): Promise<OverviewAnnouncementsData | undefined>
{
    const [ allAnnouncements, eventState ] = await Promise.all([
        loadEventTeamAnnouncements(context.event.id),
        getEventState(context.event.id),
    ]);

    if (!allAnnouncements.length || !eventState)
        return undefined;

    const volunteer = eventState.volunteers.getVolunteer(context.user.id);
    if (!volunteer)
        return undefined;

    const teamIds = new Set(volunteer.participations.map(participation => participation.teamId));
    return selectVolunteerAnnouncements(allAnnouncements, teamIds);
}
