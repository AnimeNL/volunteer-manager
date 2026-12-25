// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import Stack from '@mui/material/Stack';

import type { FeedbackEntry } from './FeedbackRow';
import { FeedbackInvitationCard } from './FeedbackInvitationCard';
import { FeedbackRow } from './FeedbackRow';
import { GroupedExpandableFeed, groupScheduleEntries } from '../components/GroupedExpandableFeed';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { requireScheduleAccess } from '../lib/access';
import db, { tFeedback, tUsers } from '@lib/database';

/**
 * Feedback page allowing volunteers to share suggestions, compliments, or issues with the
 * organisation team and review their past submissions grouped by year.
 */
export default async function ScheduleFeedbackPage(
    props: PageProps<'/schedule/[event]/feedback'>)
{
    const { event: eventSlug } = await props.params;
    const { event, user } = await requireScheduleAccess(eventSlug);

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

    const entries: FeedbackEntry[] = rows.map(row => {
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

    const years = groupScheduleEntries(
        entries,
        entry => ({ key: entry.year, label: entry.year }));

    return (
        <Page
            header={
                <Header
                    description="Tell us what you really think"
                    icon={ <ForumOutlinedIcon /> }
                    title="Feedback" />
            }>
            <Stack spacing={1.5} useFlexGap>
                <FeedbackInvitationCard eventSlug={event.slug} />
                <GroupedExpandableFeed
                    emptyDescription={
                        'Your past feedback and our replies will appear here once you send your ' +
                        'first message.'
                    }
                    emptyIcon={ <ForumOutlinedIcon fontSize="large" /> }
                    emptyTitle="No feedback shared yet"
                    groups={years}
                    queryParam="feedback"
                    renderItem={entry => <FeedbackRow key={entry.id} entry={entry} />} />
            </Stack>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Feedback', { event: 'event' });
