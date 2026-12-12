// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import BookOutlinedIcon from '@mui/icons-material/BookOutlined';

import { EmptyStateCard } from '../../components/EmptyStateCard';
import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Placeholder team Duty book page for the schedule portal.
 */
export default async function ScheduleDutyBookTeamPage(
    props: PageProps<'/schedule2/[event]/duty-book/[team]'>)
{
    const { event: eventSlug, team } = await props.params;
    const { volunteers } = await requireScheduleAccess(eventSlug);
    if (!volunteers.canSeeDutyBook(team))
        notFound();

    return (
        <Page
            header={
                <Header
                    description="Incident logs and operational notes for this team."
                    icon={ <BookOutlinedIcon /> }
                    title="Duty book" />
            }>
            <EmptyStateCard description="Not yet implemented." title="Duty book" />
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Duty book', { event: 'event' });
