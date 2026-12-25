// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { notFound } from 'next/navigation';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Button from '@mui/material/Button';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';

import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { EventTickets } from '../../../EventTickets';
import { Header } from '../../../../components/Header';
import { Page } from '../../../../components/Page';
import { TicketHoldersList } from './TicketHoldersList';
import { createScheduleMetadataFn } from '../../../../lib/generateScheduleMetadata';
import { getSchedulePath } from '../../../../lib/navigationTypes';
import { parsePositiveId, pluralize } from '../../../../lib/format';
import { requireScheduleAccess } from '../../../../lib/access';

import { kActivityType } from '@lib/database';

/**
 * Ticket holders page for a specific program event ticket product.
 */
export default async function ScheduleEventTicketHoldersPage(
    props: PageProps<'/schedule/[event]/events/[id]/tickets/[ticketId]'>)
{
    const { event: eventSlug, id, ticketId: ticketIdParam } = await props.params;
    const activityId = parsePositiveId(id);
    const eventTicketId = parsePositiveId(ticketIdParam);
    if (!activityId || !eventTicketId)
        notFound();

    const { event, eventState } = await requireScheduleAccess(
        eventSlug, { permission: { operation: 'read', permission: 'event.tickets' } });

    const activity = eventState?.program.getActivity(activityId);
    if (!activity || activity.type !== kActivityType.Program)
        notFound();

    const data = await new EventTickets(event).getHolders(
        activity.id, activity.title, eventTicketId);
    if (!data)
        notFound();

    const eventHref = getSchedulePath(event.slug, `/events/${activity.id}`);

    return (
        <Page
            header={
                <Header
                    actions={
                        <Button
                            LinkComponent={Link}
                            href={eventHref}
                            size="small"
                            startIcon={ <ArrowBackIcon fontSize="small" /> }
                            variant="text">
                            Event
                        </Button>
                    }
                    description={
                        `${data.productName} · ${pluralize(data.totalTickets, 'ticket')}`
                    }
                    icon={ <ConfirmationNumberOutlinedIcon /> }
                    title={activity.title} />
            }>
            { !data.holders.length &&
                <EmptyStateCard
                    description={
                        `No active tickets have been issued for ${data.productName} yet.`
                    } /> }
            { data.holders.length > 0 &&
                <TicketHoldersList holders={data.holders} /> }
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Tickets', { activity: 'id' }, 'Events', { event: 'event' });
