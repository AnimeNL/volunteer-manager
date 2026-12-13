// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { DisplayHelpRequestTarget } from '@lib/database/Types';
import { formatDate, formatDuration } from '@lib/Temporal';
import db, { tDisplays, tDisplaysRequests, tUsers } from '@lib/database';

import { kDisplayHelpRequestTarget } from '@lib/database/Types';

/**
 * Lifecycle status of a volunteering display help request.
 */
export type HelpRequestStatus = 'pending' | 'acknowledged' | 'closed';

/**
 * Serializable help request entry rendered on the schedule portal's Help requests page.
 */
export interface HelpRequestEntry {
    acknowledgedBy?: string;
    acknowledgedDiff?: string;
    acknowledgedFull?: string;
    acknowledgedTime?: string;
    closedBy?: string;
    closedDiff?: string;
    closedFull?: string;
    closedReason?: string;
    display: string;
    displayTime: string;
    id: number;
    receivedFull: string;
    receivedTime: string;
    status: HelpRequestStatus;
    target: DisplayHelpRequestTarget;
    targetLabel: string;
}

/**
 * Partitioned help requests payload for an event.
 */
export interface HelpRequestsPageData {
    active: HelpRequestEntry[];
    closed: HelpRequestEntry[];
}

/**
 * Compact pending help request summary displayed on the schedule Overview page.
 */
export interface PendingHelpRequestSummary {
    display: string;
    id: number;
    receivedMs: number;
    target: DisplayHelpRequestTarget;
    targetLabel: string;
}

/**
 * Raw database row returned when querying `displays_requests` joined with display and user names.
 */
export interface RawHelpRequestRow {
    acknowledgedBy?: string;
    acknowledgedDate?: Temporal.ZonedDateTime;
    closedBy?: string;
    closedDate?: Temporal.ZonedDateTime;
    closedReason?: string;
    date: Temporal.ZonedDateTime;
    display: string;
    id: number;
    target: DisplayHelpRequestTarget;
}

/**
 * Formats a `DisplayHelpRequestTarget` as a concise human-readable label.
 */
export function formatHelpRequestTarget(target: DisplayHelpRequestTarget): string {
    return target === kDisplayHelpRequestTarget.Nardo ? 'Advice' : target;
}

/**
 * Projects a raw database row into a serializable `HelpRequestEntry` in `timeZone`.
 */
export function projectHelpRequestRow(
    row: RawHelpRequestRow, timeZone: string): HelpRequestEntry
{
    const receivedZdt = row.date.withTimeZone(timeZone);
    const acknowledgedZdt = row.acknowledgedDate?.withTimeZone(timeZone);
    const closedZdt = row.closedDate?.withTimeZone(timeZone);

    let status: HelpRequestStatus = 'pending';
    if (!!row.closedBy && !!closedZdt)
        status = 'closed';
    else if (!!row.acknowledgedBy && !!acknowledgedZdt)
        status = 'acknowledged';

    const latestZdt = closedZdt ?? acknowledgedZdt ?? receivedZdt;

    return {
        acknowledgedBy: row.acknowledgedBy,
        acknowledgedDiff: row.acknowledgedDate
            ? formatDuration(row.date.until(row.acknowledgedDate), /* noPrefix= */ true)
            : undefined,
        acknowledgedFull: acknowledgedZdt
            ? formatDate(acknowledgedZdt, 'dddd[, at ]HH:mm')
            : undefined,
        acknowledgedTime: acknowledgedZdt
            ? formatDate(acknowledgedZdt, 'ddd, HH:mm')
            : undefined,
        closedBy: row.closedBy,
        closedDiff: row.closedDate
            ? formatDuration(row.date.until(row.closedDate), /* noPrefix= */ true)
            : undefined,
        closedFull: closedZdt
            ? formatDate(closedZdt, 'dddd[, at ]HH:mm')
            : undefined,
        closedReason: row.closedReason,
        display: row.display,
        displayTime: formatDate(latestZdt, 'ddd, HH:mm'),
        id: row.id,
        receivedFull: formatDate(receivedZdt, 'dddd[, at ]HH:mm'),
        receivedTime: formatDate(receivedZdt, 'ddd, HH:mm'),
        status,
        target: row.target,
        targetLabel: formatHelpRequestTarget(row.target),
    };
}

/**
 * Partitions projected help requests into `active` (pending or acknowledged) and `closed` lists.
 */
export function partitionHelpRequests(entries: readonly HelpRequestEntry[]): HelpRequestsPageData {
    const active: HelpRequestEntry[] = [];
    const closed: HelpRequestEntry[] = [];

    for (const entry of entries) {
        if (entry.status === 'closed')
            closed.push(entry);
        else
            active.push(entry);
    }

    return { active, closed };
}

/**
 * Fetches and partitions all help requests for `eventId`, ordered with pending requests first,
 * followed by acknowledged and closed requests in reverse chronological order.
 */
export async function getHelpRequests(
    eventId: number, timeZone: string): Promise<HelpRequestsPageData>
{
    const acknowledgedUserJoin = tUsers.forUseInLeftJoinAs('auj');
    const closedUserJoin = tUsers.forUseInLeftJoinAs('cuj');

    const rows = await db.selectFrom(tDisplaysRequests)
        .innerJoin(tDisplays)
            .on(tDisplays.displayId.equals(tDisplaysRequests.displayId))
        .leftJoin(acknowledgedUserJoin)
            .on(acknowledgedUserJoin.userId.equals(tDisplaysRequests.requestAcknowledgedBy))
        .leftJoin(closedUserJoin)
            .on(closedUserJoin.userId.equals(tDisplaysRequests.requestClosedBy))
        .where(tDisplaysRequests.requestEventId.equals(eventId))
        .select({
            id: tDisplaysRequests.requestId,
            date: tDisplaysRequests.requestReceivedDate,
            target: tDisplaysRequests.requestReceivedTarget,
            display: tDisplays.displayLabel.valueWhenNull(tDisplays.displayIdentifier),

            acknowledgedBy: acknowledgedUserJoin.name,
            acknowledgedDate: tDisplaysRequests.requestAcknowledgedDate,

            closedBy: closedUserJoin.name,
            closedDate: tDisplaysRequests.requestClosedDate,
            closedReason: tDisplaysRequests.requestClosedReason,
        })
        .orderBy('closedDate', 'desc nulls last')
            .orderBy('acknowledgedDate', 'desc nulls first')
            .orderBy('date', 'desc')
        .executeSelectMany();

    return partitionHelpRequests(rows.map(row => projectHelpRequestRow(row, timeZone)));
}

/**
 * Request-cached loader fetching unacknowledged, open help requests for `eventId` (most recent
 * first) for Overview and navigation indicators.
 */
export const getPendingHelpRequests = cache(
    async (eventId: number): Promise<PendingHelpRequestSummary[]> => {
        const rows = await db.selectFrom(tDisplaysRequests)
            .innerJoin(tDisplays)
                .on(tDisplays.displayId.equals(tDisplaysRequests.displayId))
            .where(tDisplaysRequests.requestEventId.equals(eventId))
                .and(tDisplaysRequests.requestAcknowledgedBy.isNull())
                .and(tDisplaysRequests.requestClosedBy.isNull())
            .select({
                id: tDisplaysRequests.requestId,
                date: tDisplaysRequests.requestReceivedDate,
                target: tDisplaysRequests.requestReceivedTarget,
                display: tDisplays.displayLabel.valueWhenNull(tDisplays.displayIdentifier),
            })
            .orderBy('date', 'desc')
            .executeSelectMany();

        return rows.map(row => ({
            display: row.display,
            id: row.id,
            receivedMs: row.date.epochMilliseconds,
            target: row.target,
            targetLabel: formatHelpRequestTarget(row.target),
        }));
    });
