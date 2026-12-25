// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { EventTickets } from '../events/EventTickets';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { QrCode } from '@components/QrCode';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { requireScheduleAccess } from '../lib/access';

/**
 * Your ticket page for the schedule portal, displaying a scannable QR code for the signed-in
 * volunteer's festival ticket.
 */
export default async function ScheduleTicketPage(props: PageProps<'/schedule/[event]/ticket'>) {
    const { event: eventSlug } = await props.params;
    const { event, user } = await requireScheduleAccess(eventSlug);
    const ticket = await new EventTickets(event).getVolunteerTicket(user.id);

    return (
        <Page
            header={
                <Header
                    description="Skip the queue, flash this"
                    icon={ <ConfirmationNumberOutlinedIcon /> }
                    title="Your ticket" />
            }>
            { !ticket &&
                <EmptyStateCard
                    description={
                        `No ticket has been issued to your account for ${event.shortName} yet.`
                    }
                    icon={ <ConfirmationNumberOutlinedIcon fontSize="large" /> }
                    title="No ticket available" /> }
            { !!ticket &&
                <Alert severity="info">
                    <AlertTitle>Arriving at {event.shortName}</AlertTitle>
                    We can’t wait to see you! Skip the queues and head straight to the Registration
                    Desk with this QR code. Ask any Steward if you need help.
                </Alert> }
            { !!ticket &&
                <Card>
                    <CardContent>
                        <Stack spacing={2.5} sx={{ alignItems: 'center' }}>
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
