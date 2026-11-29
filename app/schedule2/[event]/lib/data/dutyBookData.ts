// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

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
 * Request-cached query loading the unread Duty Book count and latest update timestamp for `userId`
 * across the comma-separated `teamIdsKey` in `eventId`.
 */
const loadDutyBookUnreadSummary = cache(
    async (eventId: number, userId: number, teamIdsKey: string): Promise<DutyBookUnreadSummary> => {
        const teamIds = teamIdsKey.split(',').map(Number);
        const dutyBookViewersJoin = tDutyBookViewers.forUseInLeftJoin();

        const row = await db.selectFrom(tDutyBook)
            .leftJoin(dutyBookViewersJoin)
                .on(dutyBookViewersJoin.dutyBookId.equals(tDutyBook.dutyBookId))
                    .and(dutyBookViewersJoin.dutyBookViewerUserId.equals(userId))
            .where(tDutyBook.dutyBookEventId.equals(eventId))
                .and(tDutyBook.dutyBookTeamId.in(teamIds))
                .and(tDutyBook.dutyBookDeleted.isNull())
                .and(dutyBookViewersJoin.dutyBookId.isNull())
            .select({
                latestUpdated: db.max(tDutyBook.dutyBookUpdated),
                unreadCount: db.countAll(),
            })
            .executeSelectNoneOrOne();

        if (!row || !row.unreadCount)
            return { unreadCount: 0 };

        return {
            latestUpdatedMs: row.latestUpdated?.epochMilliseconds,
            unreadCount: row.unreadCount,
        };
    });

/**
 * Returns the unread Duty Book count and latest update timestamp for `userId` across `teamIds` in
 * `eventId`. Returns `{ unreadCount: 0 }` when `teamIds` is empty.
 */
export async function getDutyBookUnreadSummary(
    eventId: number, teamIds: readonly number[], userId: number): Promise<DutyBookUnreadSummary>
{
    if (!teamIds.length)
        return { unreadCount: 0 };

    const teamIdsKey = [ ...teamIds ].sort((lhs, rhs) => lhs - rhs).join(',');
    return loadDutyBookUnreadSummary(eventId, userId, teamIdsKey);
}
