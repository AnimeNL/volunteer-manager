// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import Stack from '@mui/material/Stack';

import { FeedbackInvitationCard } from './FeedbackInvitationCard';
import { FeedbackRow } from './FeedbackRow';
import { GroupedExpandableFeed, groupScheduleEntries } from '../components/GroupedExpandableFeed';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getFeedbackEntries } from './feedbackData';
import { requireScheduleAccess } from '../lib/access';

/**
 * Feedback page allowing volunteers to share suggestions, compliments, or issues with the
 * organisation team and review their past submissions grouped by year.
 */
export default async function ScheduleFeedbackPage(
    props: PageProps<'/schedule2/[event]/feedback'>)
{
    const { event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const entries = await getFeedbackEntries(context);

    const years = groupScheduleEntries(
        entries,
        entry => ({ key: entry.year, label: entry.year }));

    return (
        <Page
            header={
                <Header
                    description="Suggestions, compliments, or ideas for the team."
                    icon={ <ForumOutlinedIcon /> }
                    title="Feedback" />
            }>
            <Stack spacing={1.5} useFlexGap>
                <FeedbackInvitationCard eventSlug={context.event.slug} />
                <GroupedExpandableFeed
                    emptyDescription={
                        'Your past feedback and our replies will appear here once you send your ' +
                        'first message.'
                    }
                    emptyTitle="No feedback shared yet"
                    groups={years}
                    queryParam="feedback"
                    renderItem={entry => <FeedbackRow key={entry.id} entry={entry} />} />
            </Stack>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Feedback', { event: 'event' });
