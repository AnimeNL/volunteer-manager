// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import BookOutlinedIcon from '@mui/icons-material/BookOutlined';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { requireScheduleAccess } from '../lib/access';

/**
 * Placeholder Duty book overview page for the schedule portal.
 */
export default async function ScheduleDutyBookPage(
    props: PageProps<'/schedule2/[event]/duty-book'>)
{
    const { event: eventSlug } = await props.params;
    const { eventState, volunteers } = await requireScheduleAccess(eventSlug);
    const hasDutyBook = eventState?.volunteers.getTeams().some(
        team => volunteers.canSeeDutyBook(team.id)) ?? false;
    if (!hasDutyBook)
        notFound();

    return (
        <Page
            header={
                <Header
                    description="Incident logs and operational notes across teams."
                    icon={ <BookOutlinedIcon /> }
                    title="Duty book" />
            }>
            <EmptyStateCard description="Not yet implemented." title="Duty book" />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Duty book', { event: 'event' });
