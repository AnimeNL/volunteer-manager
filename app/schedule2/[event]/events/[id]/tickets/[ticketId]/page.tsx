// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { forbidden, notFound } from 'next/navigation';

import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';

import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { Header } from '../../../../components/Header';
import { Page } from '../../../../components/Page';
import { PillBadge } from '../../../../components/PillBadge';
import { ScheduleListRow } from '../../../../components/ScheduleList';
import { ScheduleSection } from '../../../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../../../lib/generateScheduleMetadata';
import { getEventState } from '@lib/event';
import { getEventTicketHolders } from '../../../../lib/data/ticketData';
import { parsePositiveId, pluralize } from '../../../../lib/format';
import { requireScheduleAccess } from '../../../../lib/getScheduleAccess';

import { kActivityType } from '@lib/database/Types';

/**
 * Ticket holders page for a specific program event ticket product.
 */
export default async function ScheduleEventTicketHoldersPage(
    props: PageProps<'/schedule2/[event]/events/[id]/tickets/[ticketId]'>)
{
    const { event: eventSlug, id, ticketId: ticketIdParam } = await props.params;
    const { access, event } = await requireScheduleAccess(eventSlug);
    if (!access.can('event.tickets', 'read', { event: event.slug }))
        forbidden();

    const activityId = parsePositiveId(id);
    const eventTicketId = parsePositiveId(ticketIdParam);
    if (!activityId || !eventTicketId)
        notFound();

    const eventState = await getEventState(event);
    const activity = eventState?.program.getActivity(activityId);
    if (!activity || activity.type !== kActivityType.Program)
        notFound();

    const data = await getEventTicketHolders(event, activity.id, activity.title, eventTicketId);
    if (!data)
        notFound();

    return (
        <Page
            header={
                <Header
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
                <ScheduleSection title="Ticket holders">
                    { data.holders.map(holder =>
                        <ScheduleListRow
                            key={holder.id}
                            badge={
                                holder.count > 1 ? (
                                    <PillBadge
                                        color="primary"
                                        icon={
                                            <ConfirmationNumberOutlinedIcon fontSize="inherit" />
                                        }
                                        label={`${holder.count}×`}
                                        size="small"
                                        title={pluralize(holder.count, 'ticket')} />
                                ) : undefined
                            }
                            title={holder.name}
                            trailing={holder.orderNumber} /> ) }
                </ScheduleSection> }
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Tickets', { activity: 'id' }, 'Events', { event: 'event' });
