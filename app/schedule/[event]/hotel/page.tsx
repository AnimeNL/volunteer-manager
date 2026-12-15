// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import LoginOutlinedIcon from '@mui/icons-material/LoginOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import TagOutlinedIcon from '@mui/icons-material/TagOutlined';
import Typography from '@mui/material/Typography';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getVolunteerHotelBookings } from './hotelData';
import { requireScheduleAccess } from '../lib/access';

import { kPillBorderRadius } from '../Constants';

/**
 * Type describing a single confirmed hotel room booking.
 */
type HotelBooking = Awaited<ReturnType<typeof getVolunteerHotelBookings>>[number];

/**
 * Renders the interior details of a single confirmed hotel booking card.
 */
function HotelBookingDetails(props: { booking: HotelBooking }) {
    const { booking } = props;

    const sharingText =
        booking.sharingWith.length > 0
            ? booking.sharingWith.join(' & ')
            : 'Not sharing with anyone';

    const rows: { icon: React.ReactNode; primary: string; secondary: React.ReactNode }[] = [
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
            secondary: sharingText,
        },
    ];

    if (booking.reservation) {
        rows.push({
            icon: <TagOutlinedIcon fontSize="small" />,
            primary: 'Reservation number',
            secondary: (
                <Typography component="span" sx={{ fontFamily: 'monospace' }} variant="body2">
                    {booking.reservation}
                </Typography>
            ),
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
                { rows.map(({ icon, primary, secondary }) =>
                    <ListItem key={primary}>
                        <ListItemIcon>
                            {icon}
                        </ListItemIcon>
                        <ListItemText
                            primary={primary}
                            secondary={secondary} />
                    </ListItem> ) }
            </List>
            { !!booking.location &&
                <CardActions sx={{ pb: 1.5, pt: 0.5, px: 1.5 }}>
                    <Button
                        color="secondary"
                        component="a"
                        disableElevation
                        endIcon={ <OpenInNewOutlinedIcon fontSize="small" /> }
                        fullWidth
                        href={booking.location}
                        rel="noopener noreferrer"
                        size="small"
                        startIcon={ <LocationOnOutlinedIcon fontSize="small" /> }
                        sx={{
                            borderRadius: kPillBorderRadius,
                            fontWeight: 600,
                            py: 0.75,
                            textTransform: 'none',
                        }}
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
    const { event, user } = await requireScheduleAccess(eventSlug);
    const bookings = await getVolunteerHotelBookings(event, user.id);

    return (
        <Page
            header={
                <Header
                    description="Catching some sleep during the festival"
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
                    title="No hotel room assigned" /> }
            { bookings.map(booking =>
                <Card key={booking.id}>
                    <HotelBookingDetails booking={booking} />
                </Card> ) }
            { !!bookings.length &&
                <Alert severity="info">
                    <AlertTitle>Good to know</AlertTitle>
                    Check your hotel's website for exact check-in and check-out times. For any
                    questions about your room or stay, the hotel reception is your primary point of
                    contact.
                </Alert> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Hotel room', { event: 'event' });
