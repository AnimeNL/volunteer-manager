// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { ScheduleAccessContext } from '../lib/access';
import { formatDate } from '@lib/Temporal';
import db, { tFeedback, tUsers } from '@lib/database';

/**
 * Serializable feedback entry submitted by the signed-in volunteer, including the team's response
 * when one has been recorded.
 */
export interface FeedbackEntry {
    fullDate: string;
    id: number;
    response?: {
        author?: string;
        date?: string;
        text: string;
    };
    shortDate: string;
    text: string;
    year: string;
}

/**
 * Loads all feedback submitted by the signed-in volunteer, ordered newest first, with dates
 * formatted in the active event's timezone.
 */
export async function getFeedbackEntries(
    context: ScheduleAccessContext): Promise<FeedbackEntry[]>
{
    const { event, user } = context;

    const usersJoin = tUsers.forUseInLeftJoin();

    const rows = await db.selectFrom(tFeedback)
        .leftJoin(usersJoin)
            .on(usersJoin.userId.equals(tFeedback.feedbackResponseUserId))
        .where(tFeedback.userId.equals(user.id))
        .select({
            date: tFeedback.feedbackDate,
            id: tFeedback.feedbackId,
            responseAuthor: usersJoin.name,
            responseDate: tFeedback.feedbackResponseDate,
            responseText: tFeedback.feedbackResponseText,
            text: tFeedback.feedbackText,
        })
        .orderBy(tFeedback.feedbackDate, 'desc')
        .executeSelectMany();

    return rows.map(row => {
        const localDate = row.date.withTimeZone(event.timeZone);
        const responseText = row.responseText?.trim();

        return {
            fullDate: formatDate(localDate, 'MMMM D, YYYY'),
            id: row.id,
            response: responseText
                ? {
                    author: row.responseAuthor ?? undefined,
                    date: row.responseDate
                        ? formatDate(row.responseDate.withTimeZone(event.timeZone), 'MMMM D, YYYY')
                        : undefined,
                    text: responseText,
                }
                : undefined,
            shortDate: formatDate(localDate, 'MMM D'),
            text: row.text,
            year: `${localDate.year}`,
        };
    });
}
