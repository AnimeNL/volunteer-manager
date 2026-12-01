// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import HotelOutlinedIcon from '@mui/icons-material/HotelOutlined';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import LoginOutlinedIcon from '@mui/icons-material/LoginOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import TagOutlinedIcon from '@mui/icons-material/TagOutlined';
import Typography from '@mui/material/Typography';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { MonospaceText } from '../components/MonospaceText';
import { Page } from '../components/Page';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getVolunteerHotelBookings } from '../lib/data/hotelData';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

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
                <MonospaceText component="span">
                    {booking.reservation}
                </MonospaceText>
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
        </>
    );
}

/**
 * Hotel room page for the schedule portal, displaying confirmation cards for each confirmed hotel
 * booking assigned to the signed-in volunteer.
 */
export default async function ScheduleHotelPage(props: PageProps<'/schedule2/[event]/hotel'>) {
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
            { !bookings.length ? (
                <EmptyStateCard
                    description={
                        <>
                            No confirmed hotel booking has been assigned to your account for{' '}
                            {event.shortName} yet.
                        </>
                    }
                    title="No hotel room assigned" />
            ) : (
                bookings.map(booking =>
                    <Card
                        key={
                            `${booking.hotelName}:${booking.roomName}:${booking.checkIn.toString()}`
                        }>
                        <HotelBookingDetails booking={booking} />
                    </Card> )
            ) }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Hotel room', { event: 'event' });
