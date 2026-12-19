// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Chip from '@mui/material/Chip';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import Tooltip from '@mui/material/Tooltip';

import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { EventTickets } from '../../../EventTickets';
import { Header } from '../../../../components/Header';
import { Page } from '../../../../components/Page';
import { ScheduleListRow } from '../../../../components/ScheduleList';
import { ScheduleSection } from '../../../../components/ScheduleSection';
import { TooltipIconWrapper } from '@components/TooltipIconWrapper';
import { createScheduleMetadataFn } from '../../../../lib/generateScheduleMetadata';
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
                                    <Tooltip title={pluralize(holder.count, 'ticket')}>
                                        <TooltipIconWrapper>
                                            <Chip
                                                aria-label={pluralize(holder.count, 'ticket')}
                                                color="primary"
                                                icon={
                                                    <ConfirmationNumberOutlinedIcon
                                                        fontSize="inherit" />
                                                }
                                                label={`${holder.count}×`}
                                                size="small" />
                                        </TooltipIconWrapper>
                                    </Tooltip>
                                ) : undefined
                            }
                            title={holder.name}
                            trailing={holder.orderNumber}
                            virtualizeHeight={44} /> ) }
                </ScheduleSection> }
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Tickets', { activity: 'id' }, 'Events', { event: 'event' });
