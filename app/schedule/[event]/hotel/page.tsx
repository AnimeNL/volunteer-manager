// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { Fragment } from 'react';

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Divider from '@mui/material/Divider';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import LoginOutlinedIcon from '@mui/icons-material/LoginOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MuiLink from '@mui/material/Link';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import TagOutlinedIcon from '@mui/icons-material/TagOutlined';
import Typography from '@mui/material/Typography';

import type { VolunteerAccess } from '../lib/access';
import { CopyButton } from '../components/CopyButton';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getSchedulePath } from '../lib/navigationTypes';
import { getVolunteerHotelBookings } from './hotelData';
import { requireScheduleAccess } from '../lib/access';

/**
 * Type describing a single confirmed hotel room booking.
 */
type HotelBooking = Awaited<ReturnType<typeof getVolunteerHotelBookings>>[number];

/**
 * Renders the interior details of a single confirmed hotel booking card.
 */
function HotelBookingDetails(props: {
    booking: HotelBooking;
    eventSlug: string;
    volunteers: VolunteerAccess;
}) {
    const { booking, eventSlug, volunteers } = props;

    const sharingContent = booking.sharingWith.length > 0
        ? booking.sharingWith.map((roommate, index) => {
            const isVisible = roommate.userId !== undefined &&
                volunteers.queryVolunteer(roommate.userId) !== undefined;
            const key = roommate.userId !== undefined
                ? `u-${roommate.userId}`
                : `n-${index}-${roommate.name}`;

            return (
                <Fragment key={key}>
                    { index > 0 && ' & ' }
                    { isVisible &&
                        <MuiLink
                            color="primary"
                            component={Link}
                            href={getSchedulePath(eventSlug, `/volunteers/${roommate.userId}`)}
                            sx={{
                                alignItems: 'center',
                                display: 'inline-flex',
                                fontWeight: 500,
                                gap: 0.125,
                                verticalAlign: 'bottom',
                                '&:hover > span': {
                                    textDecoration: 'underline',
                                },
                            }}
                            underline="hover">
                            <span>{roommate.name}</span>
                            <ChevronRightIcon fontSize="inherit" sx={{ flexShrink: 0 }} />
                        </MuiLink> }
                    { !isVisible && roommate.name }
                </Fragment>
            );
        })
        : 'Not sharing with anyone';

    const rows: {
        icon: React.ReactNode;
        primary: string;
        secondary: React.ReactNode;
        secondaryAction?: React.ReactNode;
        textSx?: { pr: number };
    }[] = [
        {
            icon: <LoginOutlinedIcon fontSize="small" />,
            primary: 'Check-in',
            secondary: formatDate(booking.checkIn, 'dddd, MMMM D'),
        },
        {
            icon: <LogoutOutlinedIcon fontSize="small" />,
            primary: 'Check-out',
            secondary: formatDate(booking.checkOut, 'dddd, MMMM D'),
        },
        {
            icon: <PeopleOutlinedIcon fontSize="small" />,
            primary: 'Sharing with',
            secondary: sharingContent,
        },
    ];

    if (booking.reservation) {
        rows.push({
            icon: <TagOutlinedIcon fontSize="small" />,
            primary: 'Reservation number',
            secondary: (
                <Typography
                    component="span"
                    sx={{ fontFamily: 'monospace', userSelect: 'all' }}
                    variant="body2">
                    {booking.reservation}
                </Typography>
            ),
            secondaryAction: (
                <CopyButton
                    ariaLabel="Copy reservation number"
                    copiedAriaLabel="Reservation number copied"
                    toastError="Unable to copy reservation number."
                    toastKey="hotel-copy-reservation"
                    toastMessage="Reservation number copied"
                    value={booking.reservation} />
            ),
            textSx: { pr: 9 },
        });
    }

    return (
        <>
            <CardContent>
                <Typography variant="h6">
                    {booking.hotelName}
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    {booking.roomName}
                </Typography>
            </CardContent>
            <Divider />
            <List dense disablePadding>
                { rows.map(({ icon, primary, secondary, secondaryAction, textSx }) =>
                    <ListItem key={primary} secondaryAction={secondaryAction}>
                        <ListItemIcon>
                            {icon}
                        </ListItemIcon>
                        <ListItemText
                            primary={primary}
                            secondary={secondary}
                            sx={textSx} />
                    </ListItem> ) }
            </List>
            { !!booking.location &&
                <CardActions sx={{ pb: 1.5, pt: 0.5, px: 1.5 }}>
                    <Button
                        color="secondary"
                        component="a"
                        endIcon={ <OpenInNewOutlinedIcon fontSize="small" /> }
                        fullWidth
                        href={booking.location}
                        rel="noopener noreferrer"
                        size="small"
                        startIcon={ <LocationOnOutlinedIcon fontSize="small" /> }
                        sx={{ py: 0.75 }}
                        target="_blank"
                        variant="contained">
                        Open in Google Maps
                    </Button>
                </CardActions> }
        </>
    );
}

/**
 * Hotel room page for the schedule portal, displaying confirmation cards for each confirmed hotel
 * booking assigned to the signed-in volunteer.
 */
export default async function ScheduleHotelPage(props: PageProps<'/schedule/[event]/hotel'>) {
    const { event: eventSlug } = await props.params;
    const { event, user, volunteers } = await requireScheduleAccess(eventSlug);
    const bookings = await getVolunteerHotelBookings(event, user.id);

    return (
        <Page
            header={
                <Header
                    description="Sleep well between shifts"
                    icon={ <HotelOutlinedIcon /> }
                    title="Your hotel room" />
            }>
            { !bookings.length &&
                <EmptyStateCard
                    description={
                        <>
                            No confirmed hotel booking has been assigned to your account for{' '}
                            {event.shortName} yet.
                        </>
                    }
                    icon={ <HotelOutlinedIcon fontSize="large" /> }
                    title="No hotel room assigned" /> }
            { !!bookings.length &&
                <Alert severity="info">
                    <AlertTitle>Good to know</AlertTitle>
                    Check your hotel’s website for exact check-in and check-out times. For any
                    questions about your room or stay, the hotel reception is your primary point of
                    contact.
                </Alert> }
            { bookings.map(booking =>
                <Card key={booking.id}>
                    <HotelBookingDetails
                        booking={booking}
                        eventSlug={event.slug}
                        volunteers={volunteers} />
                </Card> ) }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Hotel room', { event: 'event' });
