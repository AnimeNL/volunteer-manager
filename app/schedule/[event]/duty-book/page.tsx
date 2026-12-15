// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import BookOutlinedIcon from '@mui/icons-material/BookOutlined';

import { DutyBookList } from './DutyBookList';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { ReportIncidentButton } from './ReportIncidentButton';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getDutyBookPageData } from './dutyBookData';
import { pluralize } from '../lib/format';
import { requireScheduleAccess } from '../lib/access';

/**
 * Unified Duty book page displaying chronological incident logs across all teams accessible to the
 * signed-in volunteer.
 */
export default async function ScheduleDutyBookPage(
    props: PageProps<'/schedule/[event]/duty-book'>)
{
    const { event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);
    const data = await getDutyBookPageData(context);
    if (!data)
        notFound();

    const totalCount = data.incidents.length;
    const unreadCount = data.incidents.filter(
        incident => !incident.read && !incident.redacted).length;

    let description: string;
    if (data.teams.length > 1) {
        if (totalCount === 0)
            description = 'All quiet so far';
        else if (unreadCount > 0)
            description = `${unreadCount} unread · ${pluralize(totalCount, 'entry', 'entries')}`;
        else
            description = pluralize(totalCount, 'entry', 'entries');
    } else {
        description = unreadCount > 0
            ? `${data.teams[0].name} · ${unreadCount} unread`
            : data.teams[0].name;
    }

    return (
        <Page
            header={
                <Header
                    actions={
                        <ReportIncidentButton
                            defaultTeamSlug={data.defaultTeamSlug}
                            eventSlug={context.event.slug}
                            teams={data.teams} />
                    }
                    description={description}
                    icon={ <BookOutlinedIcon /> }
                    title="Duty book" />
            }>
            <DutyBookList
                eventSlug={context.event.slug}
                incidents={data.incidents}
                teams={data.teams} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Duty book', { event: 'event' });
