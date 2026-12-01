// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { AccessControl } from '@lib/auth/access';
import db, { tDutyBook, tDutyBookViewers } from '@lib/database';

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
 * Splits a sorted comma-separated string of team IDs into numeric IDs, returning empty if blank.
 */
function parseTeamIdsKey(key: string): number[] {
    return key ? key.split(',').map(Number) : [];
}

/**
 * Request-cached query loading the unread Duty Book count and latest update timestamp for `userId`
 * across `restrictedTeamIdsKey` (excluding hidden entries not authored by `userId`) and
 * `unrestrictedTeamIdsKey` (including hidden entries) in `eventId`.
 */
const loadDutyBookUnreadSummary = cache(
    async (
        eventId: number,
        userId: number,
        restrictedTeamIdsKey: string,
        unrestrictedTeamIdsKey: string): Promise<DutyBookUnreadSummary> =>
    {
        const restrictedIds = parseTeamIdsKey(restrictedTeamIdsKey);
        const unrestrictedIds = parseTeamIdsKey(unrestrictedTeamIdsKey);
        const dutyBookViewersJoin = tDutyBookViewers.forUseInLeftJoin();

        const restrictedFilter = tDutyBook.dutyBookTeamId.in(restrictedIds).and(
            tDutyBook.dutyBookHidden.isNull().or(tDutyBook.dutyBookUserId.equals(userId)));
        const unrestrictedFilter = tDutyBook.dutyBookTeamId.in(unrestrictedIds);

        const visibilityFilter = restrictedIds.length && unrestrictedIds.length
            ? unrestrictedFilter.or(restrictedFilter)
            : (unrestrictedIds.length ? unrestrictedFilter : restrictedFilter);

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
    });

/**
 * Returns whether `access` grants unrestricted Duty Book read access (including hidden entries)
 * for `teamSlug` in `eventSlug`.
 */
export function canReadDutyBook(
    access: AccessControl, eventSlug: string, teamSlug: string): boolean
{
    return access.can('event.duty-book', 'read', { event: eventSlug, team: teamSlug });
}

/**
 * Returns the unread Duty Book count and latest update timestamp for `userId` across `dutyBooks`
 * in `eventSlug`, excluding hidden incidents unless authored by `userId` or granted
 * `event.duty-book` read access. Returns `{ unreadCount: 0 }` when `dutyBooks` is empty.
 */
export async function getDutyBookUnreadSummary(
    eventId: number,
    eventSlug: string,
    dutyBooks: readonly { id: number; team: string }[],
    userId: number,
    access: AccessControl): Promise<DutyBookUnreadSummary>
{
    if (!dutyBooks.length)
        return { unreadCount: 0 };

    const restrictedIds: number[] = [];
    const unrestrictedIds: number[] = [];

    for (const entry of dutyBooks) {
        if (canReadDutyBook(access, eventSlug, entry.team))
            unrestrictedIds.push(entry.id);
        else
            restrictedIds.push(entry.id);
    }

    restrictedIds.sort((lhs, rhs) => lhs - rhs);
    unrestrictedIds.sort((lhs, rhs) => lhs - rhs);

    return loadDutyBookUnreadSummary(
        eventId, userId, restrictedIds.join(','), unrestrictedIds.join(','));
}
