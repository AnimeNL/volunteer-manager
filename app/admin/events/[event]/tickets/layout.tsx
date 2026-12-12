// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Diversity1Icon from '@mui/icons-material/Diversity1';
import LocalActivityOutlinedIcon from '@mui/icons-material/LocalActivityOutlined';
import PublicIcon from '@mui/icons-material/Public';

import { SectionTabContext } from '@app/admin/components/SectionTabContext';
import { createTicketService } from '@lib/tickets';
import { or, requireAuthenticationWithEvent } from '@lib/auth';

/**
 * The <EventTicketsLayout> provides the necessary context for tabs to work across these pages.
 */
export default async function EventTicketsLayout(
    props: LayoutProps<'/admin/events/[event]/tickets'>)
{
    const { access, event } = await requireAuthenticationWithEvent(props, or(
        { permission: 'volunteers.tickets', operation: 'read' },
        { permission: 'event.tickets', operation: 'read' },
    ));

    const service = await createTicketService(event.id);
    const canManageVolunteerTickets = !!service?.capabilities.canManageVolunteerTickets;
    const volunteerTicketPermission = {
        permission: 'volunteers.tickets' as const,
        operation: 'read' as const,
        scope: { event: event.slug },
    };

    return (
        <SectionTabContext access={access} tabs={[
            {
                Icon: LocalActivityOutlinedIcon,
                condition: canManageVolunteerTickets,
                label: 'Volunteers',
                url: `/admin/events/${event.slug}/tickets/volunteers`,
                urlMatchMode: 'prefix',
                permission: volunteerTicketPermission,
            },
            {
                Icon: Diversity1Icon,
                condition: canManageVolunteerTickets,
                label: 'Associates',
                url: `/admin/events/${event.slug}/tickets/associates`,
                urlMatchMode: 'prefix',
                permission: volunteerTicketPermission,
            },
            {
                Icon: PublicIcon,
                label: 'Visitors',
                url: `/admin/events/${event.slug}/tickets/visitors`,
                urlMatchMode: 'prefix',
                permission: {
                    permission: 'event.tickets',  // note: different from volunteers.tickets
                    operation: 'read',
                    scope: { event: event.slug },
                },
            }
        ]}>
            {props.children}
        </SectionTabContext>
    );
}
