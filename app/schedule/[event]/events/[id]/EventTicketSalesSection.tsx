// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';

import type { EventTicketSalesEntry } from '../EventTickets';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { getSchedulePath } from '../../lib/navigationTypes';

/**
 * Props accepted by the <EventTicketSalesSection> component.
 */
interface EventTicketSalesSectionProps {
    activityId: number;
    canViewTickets: boolean;
    eventSlug: string;
    sales: EventTicketSalesEntry[];
}

/**
 * Displays ticket sales and capacity progress for a programme event when sales reporting is
 * enabled.
 */
export function EventTicketSalesSection(props: EventTicketSalesSectionProps) {
    const { activityId, canViewTickets, eventSlug, sales } = props;
    if (!sales.length)
        return null;

    return (
        <ScheduleSection title="Tickets sold">
            { sales.map(entry => {
                const isSoldOut = entry.limit !== undefined && entry.sold >= entry.limit;
                const progress = entry.limit !== undefined
                    ? Math.min(100, Math.round((entry.sold / entry.limit) * 100))
                    : undefined;
                const progressColor = isSoldOut
                    ? 'error'
                    : ((progress ?? 0) < 75 ? 'success' : 'warning');
                const euros = entry.price !== undefined ? entry.price / 100 : undefined;
                const price = euros !== undefined
                    ? ` · €${Number.isInteger(euros) ? euros : euros.toFixed(2)}`
                    : '';

                const suffix = entry.limit !== undefined
                    ? ` / ${entry.limit}${price}`
                    : ` sold${price}`;
                const trailing = (
                    <>
                        <Box
                            component="span"
                            sx={{
                                color: isSoldOut ? 'error.main' : 'text.primary',
                                fontWeight: isSoldOut ? 600 : 500,
                            }}>
                            {entry.sold}
                        </Box>
                        {suffix}
                    </>
                );

                const href = canViewTickets
                    ? getSchedulePath(eventSlug, `/events/${activityId}/tickets/${entry.id}`)
                    : undefined;

                return (
                    <ScheduleListRow
                        key={entry.id}
                        chevron={canViewTickets}
                        href={href}
                        progress={progress}
                        progressColor={progressColor}
                        title={entry.name}
                        trailing={trailing} />
                );
            }) }
        </ScheduleSection>
    );
}
