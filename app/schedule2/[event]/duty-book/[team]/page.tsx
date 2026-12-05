// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import BookOutlinedIcon from '@mui/icons-material/BookOutlined';

import { PlaceholderPage } from '../../components/PlaceholderPage';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getVolunteerAccess, requireScheduleAccess } from '../../lib/access';

/**
 * Placeholder team Duty book page for the schedule portal.
 */
export default async function ScheduleDutyBookTeamPage(
    props: PageProps<'/schedule2/[event]/duty-book/[team]'>)
{
    const { event: eventSlug, team } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const volunteerAccess = await getVolunteerAccess(context);
    if (!volunteerAccess.canSeeDutyBook(team))
        notFound();

    return (
        <PlaceholderPage
            description="Incident logs and operational notes for this team."
            icon={ <BookOutlinedIcon /> }
            params={props.params}
            title="Duty book" />
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Duty book', { event: 'event' });
