// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';

import { Header } from '../components/Header';
import { HelpRequestsFeed } from './HelpRequestsFeed';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getHelpRequests } from './helpRequestData';
import { requireScheduleAccess } from '../lib/access';

/**
 * Help requests page displaying active triage cards and closed request history for volunteering
 * leads with the `event.help-requests` permission.
 */
export default async function ScheduleHelpRequestsPage(
    props: PageProps<'/schedule2/[event]/help-requests'>)
{
    const { event: eventSlug } = await props.params;
    const { event } = await requireScheduleAccess(eventSlug, { permission: 'event.help-requests' });
    const { active, closed } = await getHelpRequests(event.id, event.timeZone);

    return (
        <Page
            header={
                <Header
                    description="Active requests for assistance across the venue."
                    icon={ <NotListedLocationOutlinedIcon /> }
                    title="Help requests" />
            }>
            <HelpRequestsFeed active={active} closed={closed} eventSlug={event.slug} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Help requests', { event: 'event' });
