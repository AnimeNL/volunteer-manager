// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { ScheduleAccessContext, VolunteerAccess } from '../lib/access';
import { Cache } from '@lib/cache';
import { formatDate } from '@lib/Temporal';
import { getLogicalDate } from '../lib/programTime';
import { getSchedulePath } from '../lib/navigationTypes';
import db, { kFileType, tDutyBook, tDutyBookAttachments, tDutyBookViewers, tStorage, tUsers }
    from '@lib/database';

/**
 * Team metadata for filtering and labelling entries in the unified Duty Book feed.
 */
export interface DutyBookTeam {
    colour: string;
    id: number;
    name: string;
    slug: string;
}

/**
 * Photo attachment exposed on a Duty Book incident for an authorised viewer.
 */
interface DutyBookPhoto {
    hash: string;
    isPublic: boolean;
    url: string;
}

/**
 * Serializable Duty Book incident rendered in the volunteer schedule portal.
 */
export interface DutyBookIncident {
    adminHref?: string;
    authorHref?: string;
    authorName?: string;
    dateKey: string;
    dayLabel: string;
    hidden: boolean;
    id: number;
    isSelf: boolean;
    photos: DutyBookPhoto[];
    read: boolean;
    redacted: boolean;
    summary?: string;
    teamColour: string;
    teamName: string;
    teamSlug: string;
    text?: string;
    time: string;
}

/**
 * Page payload for the unified Duty Book view.
 */
export interface DutyBookPageData {
    defaultTeamSlug: string;
    incidents: DutyBookIncident[];
    teams: DutyBookTeam[];
}

/**
 * Summary of unread Duty Book entries across a volunteer's accessible teams for an event.
 */
interface DutyBookUnreadSummary {
    /**
     * Epoch millisecond timestamp of the most recently updated unread entry, if any.
     */
    latestUpdatedMs?: number;

    /**
     * Total number of unread Duty Book entries.
     */
    unreadCount: number;
}

/**
 * Lightweight cached Duty Book incident row used to project search index entries.
 */
interface CachedDutyBookSearchRow {
    authorUserId: number;
    hidden: boolean;
    id: number;
    summary?: string;
    teamId: number;
    text: string;
}

/**
 * Viewer-scoped Duty Book incident entry exposed to the schedule search index.
 */
export interface DutyBookSearchEntry {
    hidden: boolean;
    id: number;
    summary?: string;
    teamId: number;
    text: string;
}

/**
 * Loads non-deleted Duty Book incidents for `context`, filtered to teams and visibility levels the
 * signed-in viewer is authorised to read. Redacted incidents are omitted so neither their summary
 * nor their text leaks into the client search index.
 */
export async function getDutyBookSearchEntries(context: ScheduleAccessContext): Promise<{
    cacheKey: readonly CachedDutyBookSearchRow[] | undefined;
    entries: DutyBookSearchEntry[];
}> {
    const { event, user, volunteers } = context;
    const cachedRows = await Cache.getInstance('VolunteerPortal')
        .getOrInsert<CachedDutyBookSearchRow[]>({ eventId: event.id, type: 'duty-book' },
            async () => {
                const dbRows = await db.selectFrom(tDutyBook)
                    .where(tDutyBook.dutyBookEventId.equals(event.id))
                        .and(tDutyBook.dutyBookDeleted.isNull())
                    .select({
                        authorUserId: tDutyBook.dutyBookUserId,
                        hidden: tDutyBook.dutyBookHidden.isNotNull(),
                        id: tDutyBook.dutyBookId,
                        summary: tDutyBook.dutyBookAiSummary,
                        teamId: tDutyBook.dutyBookTeamId,
                        text: tDutyBook.dutyBookIncident,
                    })
                    .orderBy(tDutyBook.dutyBookUpdated, 'desc')
                    .executeSelectMany();

                return dbRows.map(row => ({
                    authorUserId: row.authorUserId,
                    hidden: row.hidden,
                    id: row.id,
                    summary: row.summary ?? undefined,
                    teamId: row.teamId,
                    text: row.text,
                }));
            });

    const rows = cachedRows ?? [];
    const entries: DutyBookSearchEntry[] = [];
    for (const row of rows) {
        if (!volunteers.canSeeDutyBook(row.teamId))
            continue;

        const isSelf = row.authorUserId === user.id;
        if (!isSelf && row.hidden && !volunteers.canReadHiddenDutyBook(row.teamId))
            continue;

        entries.push({
            hidden: row.hidden,
            id: row.id,
            summary: row.summary,
            teamId: row.teamId,
            text: row.text,
        });
    }

    return { cacheKey: cachedRows ?? undefined, entries };
}

/**
 * Loads all accessible Duty Book teams and incidents for `context`, redacting hidden entries that
 * the signed-in volunteer is not authorized to read. Returns `undefined` when the viewer has no
 * accessible Duty Books for this event.
 */
export async function getDutyBookPageData(
    context: ScheduleAccessContext): Promise<DutyBookPageData | undefined>
{
    const { access, event, eventState, user, volunteers } = context;

    const teams: DutyBookTeam[] = (eventState?.volunteers.getTeams() ?? [])
        .filter(team => volunteers.canSeeDutyBook(team.id))
        .map(team => ({
            colour: team.colourLight,
            id: team.id,
            name: team.name,
            slug: team.slug,
        }));

    if (!teams.length)
        return undefined;

    const teamsById = new Map(teams.map(team => [ team.id, team ]));
    const adminReadableTeamIds = new Set<number>();
    for (const team of teams) {
        if (access.can('event.duty-book', 'read', { event: event.slug, team: team.slug }))
            adminReadableTeamIds.add(team.id);
    }

    const dutyBookViewersJoin = tDutyBookViewers.forUseInLeftJoin();

    const rows = await db.selectFrom(tDutyBook)
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tDutyBook.dutyBookUserId))
        .leftJoin(dutyBookViewersJoin)
            .on(dutyBookViewersJoin.dutyBookId.equals(tDutyBook.dutyBookId))
                .and(dutyBookViewersJoin.dutyBookViewerUserId.equals(user.id))
        .where(tDutyBook.dutyBookEventId.equals(event.id))
            .and(tDutyBook.dutyBookTeamId.in(teams.map(team => team.id)))
            .and(tDutyBook.dutyBookDeleted.isNull())
        .select({
            authorName: tUsers.name,
            authorUserId: tUsers.userId,
            created: tDutyBook.dutyBookCreated,
            hidden: tDutyBook.dutyBookHidden.isNotNull(),
            id: tDutyBook.dutyBookId,
            read: dutyBookViewersJoin.dutyBookViewerDate.isNotNull(),
            summary: tDutyBook.dutyBookAiSummary,
            teamId: tDutyBook.dutyBookTeamId,
            text: tDutyBook.dutyBookIncident,
        })
        .orderBy(tDutyBook.dutyBookCreated, 'desc')
        .executeSelectMany();

    const attachmentRows = rows.length > 0
        ? await db.selectFrom(tDutyBookAttachments)
            .innerJoin(tStorage)
                .on(tStorage.fileId.equals(tDutyBookAttachments.fileId))
                    .and(tStorage.fileType.equals(kFileType.DutyBookPhoto))
            .where(tDutyBookAttachments.dutyBookId.in(rows.map(row => row.id)))
                .and(tDutyBookAttachments.attachmentDeleted.isNull())
            .select({
                dutyBookId: tDutyBookAttachments.dutyBookId,
                hash: tStorage.fileHash,
                isPublic: tDutyBookAttachments.attachmentPublic.equals(/* true= */ 1),
            })
            .orderBy(tDutyBookAttachments.attachmentOrder, 'asc')
            .orderBy(tDutyBookAttachments.dutyBookAttachmentId, 'asc')
            .executeSelectMany()
        : [];

    const attachmentsByIncident = new Map<number, typeof attachmentRows>();
    for (const attachment of attachmentRows) {
        const list = attachmentsByIncident.get(attachment.dutyBookId) ?? [];
        list.push(attachment);
        attachmentsByIncident.set(attachment.dutyBookId, list);
    }

    const incidents: DutyBookIncident[] = [];
    for (const row of rows) {
        const team = teamsById.get(row.teamId);
        if (!team)
            continue;

        const isSelf = row.authorUserId === user.id;
        const canAccessContent =
            isSelf || !row.hidden || volunteers.canReadHiddenDutyBook(team.id);
        const hasAdminAccess = adminReadableTeamIds.has(team.id);

        const localTime = row.created.withTimeZone(event.timeZone);
        const logicalDate = getLogicalDate(localTime);

        const canAccessAuthorProfile =
            canAccessContent && volunteers.queryVolunteer(row.authorUserId) !== undefined;
        const adminHref = hasAdminAccess
            ? `/admin/events/${event.slug}/${team.slug}/duty-book/${row.id}`
            : undefined;

        const photos: DutyBookPhoto[] = canAccessContent
            ? (attachmentsByIncident.get(row.id) ?? [])
                .filter(attachment => attachment.isPublic || isSelf || hasAdminAccess)
                .map(attachment => ({
                    hash: attachment.hash,
                    isPublic: attachment.isPublic,
                    url: getSchedulePath(
                        event.slug, `/duty-book/photos/${row.id}/${attachment.hash}`),
                }))
            : [];

        incidents.push({
            adminHref,
            authorHref: canAccessAuthorProfile
                ? getSchedulePath(event.slug, `/volunteers/${row.authorUserId}`)
                : undefined,
            authorName: canAccessContent ? row.authorName : undefined,
            dateKey: logicalDate.toString(),
            dayLabel: formatDate(logicalDate, 'dddd, MMMM D'),
            hidden: row.hidden,
            id: row.id,
            isSelf,
            photos,
            read: row.read,
            redacted: !canAccessContent,
            summary: canAccessContent ? (row.summary ?? undefined) : undefined,
            teamColour: team.colour,
            teamName: team.name,
            teamSlug: team.slug,
            text: canAccessContent ? row.text : undefined,
            time: formatDate(localTime, 'HH:mm'),
        });
    }

    const defaultTeamSlug =
        teams.find(team => volunteers.isMemberTeam(team.id))?.slug ?? teams[0].slug;

    return { defaultTeamSlug, incidents, teams };
}

/**
 * Returns the unread Duty Book count and latest update timestamp for `userId` across `dutyBooks`
 * in `eventId`, excluding hidden incidents unless authored by `userId` or granted unrestricted
 * Duty Book read access via `volunteerAccess`. Returns `{ unreadCount: 0 }` when `dutyBooks` is
 * empty.
 */
export async function getDutyBookUnreadSummary(
    eventId: number,
    dutyBooks: readonly { id: number }[],
    userId: number,
    volunteerAccess: VolunteerAccess): Promise<DutyBookUnreadSummary>
{
    if (!dutyBooks.length)
        return { unreadCount: 0 };

    const restrictedIds: number[] = [];
    const unrestrictedIds: number[] = [];

    for (const entry of dutyBooks) {
        if (volunteerAccess.canReadHiddenDutyBook(entry.id))
            unrestrictedIds.push(entry.id);
        else
            restrictedIds.push(entry.id);
    }

    const dutyBookViewersJoin = tDutyBookViewers.forUseInLeftJoin();

    const restrictedFilter = restrictedIds.length
        ? tDutyBook.dutyBookTeamId.in(restrictedIds).and(
            tDutyBook.dutyBookHidden.isNull().or(tDutyBook.dutyBookUserId.equals(userId)))
        : undefined;
    const unrestrictedFilter = unrestrictedIds.length
        ? tDutyBook.dutyBookTeamId.in(unrestrictedIds)
        : undefined;

    const visibilityFilter = restrictedFilter && unrestrictedFilter
        ? unrestrictedFilter.or(restrictedFilter)
        : (unrestrictedFilter ?? restrictedFilter)!;

    const row = await db.selectFrom(tDutyBook)
        .leftJoin(dutyBookViewersJoin)
            .on(dutyBookViewersJoin.dutyBookId.equals(tDutyBook.dutyBookId))
                .and(dutyBookViewersJoin.dutyBookViewerUserId.equals(userId))
        .where(tDutyBook.dutyBookEventId.equals(eventId))
            .and(visibilityFilter)
            .and(tDutyBook.dutyBookDeleted.isNull())
            .and(dutyBookViewersJoin.dutyBookId.isNull())
        .select({
            latestUpdated: db.max(tDutyBook.dutyBookUpdated),
            unreadCount: db.countAll(),
        })
        .executeSelectNoneOrOne();

    if (!row?.unreadCount)
        return { unreadCount: 0 };

    return {
        latestUpdatedMs: row.latestUpdated?.epochMilliseconds,
        unreadCount: row.unreadCount,
    };
}
