// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { DisplayHelpRequestTarget } from '@lib/database';
import { formatDate, formatDuration } from '@lib/Temporal';
import db, { kDisplayHelpRequestTarget, tDisplays, tDisplaysRequests, tUsers }
    from '@lib/database';

const kDayTimeFormat = 'dddd, HH:mm';
const kFullTimeFormat = 'dddd[, at ]HH:mm';
const kShortTimeFormat = 'ddd, HH:mm';

const kWarningResponseThresholdMs = 5 * 60 * 1000;
const kErrorResponseThresholdMs = 15 * 60 * 1000;
const kDirectCloseToleranceMs = 1000;

type HelpRequestResponseTone = 'error' | 'textSecondary' | 'warning';
type HelpRequestStatus = 'pending' | 'acknowledged' | 'closed';

/**
 * Serialisable help request entry rendered on the schedule portal's Help requests page.
 */
export interface HelpRequestEntry {
    acknowledgedBy?: string;
    acknowledgedDiff?: string;
    acknowledgedFull?: string;
    acknowledgedTime?: string;
    acknowledgedTone?: HelpRequestResponseTone;
    closedBy?: string;
    closedDiff?: string;
    closedFull?: string;
    closedReason?: string;
    closedTone?: HelpRequestResponseTone;
    directClose?: boolean;
    display: string;
    displayTime?: string;
    displayTimeShort?: string;
    id: number;
    receivedFull?: string;
    receivedTime?: string;
    status: HelpRequestStatus;
    target: DisplayHelpRequestTarget;
}

/**
 * Compact pending help request summary displayed on the schedule Overview page.
 */
export interface PendingHelpRequestSummary {
    display: string;
    id: number;
    receivedMs: number;
    targetLabel: string;
}

/**
 * Loads and projects help requests for the schedule portal.
 */
export class HelpRequests {
    /**
     * Request-cached loader fetching unacknowledged, open help requests for `eventId` (most
     * recent first) for Overview and navigation indicators.
     */
    static readonly getPending = cache(
        async (eventId: number): Promise<PendingHelpRequestSummary[]> => {
            const rows = await db.selectFrom(tDisplaysRequests)
                .innerJoin(tDisplays)
                    .on(tDisplays.displayId.equals(tDisplaysRequests.displayId))
                .where(tDisplaysRequests.requestEventId.equals(eventId)
                    .and(tDisplaysRequests.requestAcknowledgedBy.isNull())
                    .and(tDisplaysRequests.requestClosedBy.isNull()))
                .select({
                    date: tDisplaysRequests.requestReceivedDate,
                    display: tDisplays.displayLabel.valueWhenNull(tDisplays.displayIdentifier),
                    id: tDisplaysRequests.requestId,
                    target: tDisplaysRequests.requestReceivedTarget,
                })
                .orderBy('date', 'desc')
                .executeSelectMany();

            return rows.map(row => ({
                display: row.display,
                id: row.id,
                receivedMs: row.date.epochMilliseconds,
                targetLabel: row.target === kDisplayHelpRequestTarget.Nardo ? 'Advice' : row.target,
            }));
        });

    /**
     * Fetches and partitions all help requests for `eventId`, ordered with pending requests first,
     * followed by acknowledged and closed requests in reverse chronological order.
     */
    static async getRequests(eventId: number, timeZone: string): Promise<{
        active: HelpRequestEntry[];
        closed: HelpRequestEntry[];
    }> {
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
                acknowledgedById: tDisplaysRequests.requestAcknowledgedBy,
                acknowledgedDate: tDisplaysRequests.requestAcknowledgedDate,

                closedBy: closedUserJoin.name,
                closedById: tDisplaysRequests.requestClosedBy,
                closedDate: tDisplaysRequests.requestClosedDate,
                closedReason: tDisplaysRequests.requestClosedReason,
            })
            .orderBy('closedDate', 'desc nulls last')
                .orderBy('acknowledgedDate', 'desc nulls first')
                .orderBy('date', 'desc')
            .executeSelectMany();

        const active: HelpRequestEntry[] = [];
        const closed: HelpRequestEntry[] = [];
        const fmt = (zdt?: Temporal.ZonedDateTime, pattern = kDayTimeFormat) =>
            zdt ? formatDate(zdt, pattern) : undefined;

        for (const row of rows) {
            const receivedZdt = row.date.withTimeZone(timeZone);
            const acknowledgedZdt = row.acknowledgedDate?.withTimeZone(timeZone);
            const closedZdt = row.closedDate?.withTimeZone(timeZone);

            let status: HelpRequestStatus = 'pending';
            if (!!row.closedBy && !!closedZdt)
                status = 'closed';
            else if (!!row.acknowledgedBy && !!acknowledgedZdt)
                status = 'acknowledged';

            const elapsedSince = (target?: Temporal.ZonedDateTime) =>
                target ? formatDuration(row.date.until(target), { noPrefix: true }) : undefined;

            const toneFor = (
                target?: Temporal.ZonedDateTime): HelpRequestResponseTone | undefined =>
            {
                if (!target)
                    return undefined;

                const elapsedMs = target.epochMilliseconds - row.date.epochMilliseconds;
                if (elapsedMs >= kErrorResponseThresholdMs)
                    return 'error';
                return elapsedMs >= kWarningResponseThresholdMs ? 'warning' : 'textSecondary';
            };

            const directClose = status === 'closed' &&
                row.acknowledgedById !== undefined &&
                row.acknowledgedById === row.closedById &&
                row.acknowledgedDate !== undefined &&
                row.closedDate !== undefined &&
                Math.abs(row.closedDate.epochMilliseconds -
                    row.acknowledgedDate.epochMilliseconds) < kDirectCloseToleranceMs;

            const entry: HelpRequestEntry = {
                acknowledgedBy: row.acknowledgedBy,
                acknowledgedDiff: elapsedSince(row.acknowledgedDate),
                acknowledgedFull: status === 'closed'
                    ? fmt(acknowledgedZdt, kFullTimeFormat)
                    : undefined,
                acknowledgedTime: status === 'acknowledged' ? fmt(acknowledgedZdt) : undefined,
                acknowledgedTone: toneFor(row.acknowledgedDate),
                closedBy: row.closedBy,
                closedDiff: elapsedSince(row.closedDate),
                closedFull: fmt(closedZdt, kFullTimeFormat),
                closedReason: row.closedReason,
                closedTone: toneFor(row.closedDate),
                directClose,
                display: row.display,
                displayTime: status === 'closed' ? fmt(closedZdt) : undefined,
                displayTimeShort: status === 'closed' ? fmt(closedZdt, kShortTimeFormat) : undefined,
                id: row.id,
                receivedFull: status !== 'acknowledged'
                    ? fmt(receivedZdt, kFullTimeFormat)
                    : undefined,
                receivedTime: status !== 'closed' ? fmt(receivedZdt) : undefined,
                status,
                target: row.target,
            };

            if (entry.status === 'closed')
                closed.push(entry);
            else
                active.push(entry);
        }

        return { active, closed };
    }
}
