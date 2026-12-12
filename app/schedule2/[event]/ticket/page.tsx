// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { QrCode } from '@components/QrCode';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getVolunteerTicket } from './volunteerTicketData';
import { requireScheduleAccess } from '../lib/access';

/**
 * Your ticket page for the schedule portal, displaying a scannable QR code for the signed-in
 * volunteer's festival ticket.
 */
export default async function ScheduleTicketPage(props: PageProps<'/schedule2/[event]/ticket'>) {
    const { event: eventSlug } = await props.params;
    const { event, user } = await requireScheduleAccess(eventSlug);
    const ticket = await getVolunteerTicket(event, user.id);

    return (
        <Page
            header={
                <Header
                    description="Welcoming you to the festival"
                    icon={ <ConfirmationNumberOutlinedIcon /> }
                    title="Your ticket" />
            }>
            { !ticket &&
                <EmptyStateCard
                    description={
                        `No ticket has been issued to your account for ${event.shortName} yet.`
                    }
                    title="No ticket available" /> }
            { !!ticket &&
                <Card>
                    <CardContent>
                        <Stack spacing={2.5} sx={{ alignItems: 'center' }}>
                            <Typography variant="body2" sx={{ alignSelf: 'stretch' }}>
                                We can't wait to see you! Feel free to skip the queues when you
                                arrive and head straight to the Registration Desk. Just ask a
                                Steward if you need any help.
                            </Typography>
                            <QrCode
                                content={ticket.barcode}
                                framed
                                sx={{ maxWidth: 400, width: '80%' }} />
                            <Stack spacing={0.25} sx={{ alignItems: 'center' }}>
                                <Typography color="textSecondary" sx={{ fontFamily: 'monospace' }}
                                            variant="body2">
                                    {ticket.barcode}
                                </Typography>
                                <Typography color="textSecondary" sx={{ fontFamily: 'monospace' }}
                                            variant="body2">
                                    Order: {ticket.orderNumber}
                                </Typography>
                            </Stack>
                        </Stack>
                    </CardContent>
                </Card> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Your ticket', { event: 'event' });
