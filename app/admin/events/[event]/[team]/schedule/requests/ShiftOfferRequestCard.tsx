// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';

import { default as MuiLink } from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircleIcon from '@mui/icons-material/Circle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InfoIcon from '@mui/icons-material/Info';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import PersonSearchIcon from '@mui/icons-material/PersonSearch';
import ScheduleIcon from '@mui/icons-material/Schedule';
import Stack from '@mui/material/Stack';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import Tooltip from '@mui/material/Tooltip';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import { Avatar } from '@components/Avatar';
import { LocalDateTime } from '@app/admin/components/LocalDateTime';

import { decideShiftOfferRequest } from './ShiftOfferRequestsActions';

/**
 * Information about an open shift offer request displayed in `<ShiftOfferRequestCard>`.
 */
export interface ShiftOfferRequest {
    scheduleId: number;
    userId: number;
    name: string;
    firstName: string;
    avatar?: string;
    phoneNumber?: string;
    roleName: string;
    shiftId?: number;
    shiftName: string;
    shiftColour?: string;
    dayLabel: string;
    timeRange: string;
    durationLabel: string;
    offerRequested: string;
}

/**
 * Props accepted by the `<ShiftOfferRequestCard>` component.
 */
interface ShiftOfferRequestCardProps {
    eventSlug: string;
    teamSlug: string;
    readOnly: boolean;
    request: ShiftOfferRequest;
}

/**
 * Displays an individual open shift offer request card with volunteer details, shift metadata,
 * header actions (WhatsApp and volunteer profile), and Approve / Reject actions.
 */
export function ShiftOfferRequestCard(props: ShiftOfferRequestCardProps) {
    const { eventSlug, readOnly, request, teamSlug } = props;

    const router = useRouter();
    const [ loading, setLoading ] = useState<boolean>(false);
    const [ error, setError ] = useState<string | undefined>();

    const handleDecision = useCallback(async (approved: boolean) => {
        setLoading(true);
        setError(undefined);

        let result;
        try {
            result = await decideShiftOfferRequest(eventSlug, teamSlug, {
                scheduleId: request.scheduleId,
                approved,
            });
        } catch {
            setError('An unexpected error occurred while updating the request.');
            setLoading(false);
            return;
        }

        if (result.success) {
            router.refresh();
            return;
        }

        setError(result.error ?? 'Could not update the shift offer request.');
        setLoading(false);
    }, [ eventSlug, request.scheduleId, router, teamSlug ]);

    const avatarUrl = request.avatar ? `/blob/${request.avatar}.png` : undefined;
    const whatsAppDigits = request.phoneNumber?.replace(/[^\d]/g, '');

    const volunteerHref = `/admin/events/${eventSlug}/${teamSlug}/volunteers/${request.userId}`;
    const shiftHref = request.shiftId
        ? `/admin/events/${eventSlug}/${teamSlug}/shifts/${request.shiftId}`
        : undefined;

    return (
        <Paper sx={{ display: 'flex', minHeight: '100%' }}>
            <Stack direction="column" sx={{ width: '100%' }}>
                <CardHeader
                    action={
                        <Stack direction="row">
                            { !!whatsAppDigits &&
                                <IconButton
                                    aria-label={`Send ${request.firstName} a WhatsApp message`}
                                    component="a"
                                    href={`https://wa.me/${whatsAppDigits}`}
                                    rel="noopener noreferrer"
                                    sx={{ mt: 1.5, mr: 1 }}
                                    target="_blank">
                                    <Tooltip title={`Send ${request.firstName} a WhatsApp message`}>
                                        <WhatsAppIcon color="success" fontSize="small" />
                                    </Tooltip>
                                </IconButton> }
                            { !whatsAppDigits &&
                                <Tooltip title="No phone number on file">
                                    <span>
                                        <IconButton disabled aria-label="No phone number on file"
                                                    sx={{ mt: 1.5, mr: 1 }}>
                                            <WhatsAppIcon fontSize="small" />
                                        </IconButton>
                                    </span>
                                </Tooltip> }
                            <IconButton component={Link} href={volunteerHref}
                                        sx={{ mt: 1.5, mr: 1 }}>
                                <Tooltip title="Volunteer information">
                                    <PersonSearchIcon fontSize="small" />
                                </Tooltip>
                            </IconButton>
                        </Stack>
                    }
                    avatar={
                        <Avatar src={avatarUrl}>
                            {request.name}
                        </Avatar>
                    }
                    slotProps={{ title: { variant: 'subtitle1' } }}
                    subheader={
                        <LocalDateTime dateTime={request.offerRequested}
                                       format="dddd, MMMM D, YYYY [at] HH:mm" />
                    }
                    title={request.name} />
                <Divider />
                <CardContent sx={{ flex: 1, py: '0 !important' }}>
                    <List dense>
                        <ListItem sx={{ px: 1.2 }}>
                            <ListItemIcon>
                                <CircleIcon
                                    fontSize="small"
                                    sx={{ color: request.shiftColour ?? '#760707' }} />
                            </ListItemIcon>
                            <ListItemText primary={
                                <>
                                    Offering their{' '}
                                    { !!shiftHref &&
                                        <MuiLink component={Link} href={shiftHref}>
                                            <strong>{request.shiftName}</strong>
                                        </MuiLink> }
                                    { !shiftHref && <strong>{request.shiftName}</strong> }
                                    {' '}shift.
                                </>
                            } />
                        </ListItem>
                        <ListItem sx={{ px: 1.2 }}>
                            <ListItemIcon>
                                <ScheduleIcon fontSize="small" color="info" />
                            </ListItemIcon>
                            <ListItemText primary={
                                <>
                                    Scheduled on <strong>{request.dayLabel}</strong> from{' '}
                                    <strong>{request.timeRange}</strong> ({request.durationLabel}).
                                </>
                            } />
                        </ListItem>
                        <ListItem sx={{ px: 1.2 }}>
                            <ListItemIcon>
                                <InfoIcon fontSize="small" color="info" />
                            </ListItemIcon>
                            <ListItemText primary={
                                <>
                                    {request.firstName} is volunteering as{' '}
                                    <strong>{request.roleName}</strong>.
                                </>
                            } />
                        </ListItem>
                    </List>
                    { !!error &&
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {error}
                        </Alert> }
                </CardContent>
                { !readOnly &&
                    <>
                        <Divider />
                        <CardActions disableSpacing sx={{ justifyContent: 'flex-end', gap: 2 }}>
                            <Button
                                color="error"
                                disabled={loading}
                                onClick={ () => handleDecision(false) }
                                size="small"
                                startIcon={ <ThumbDownIcon /> }>
                                Reject
                            </Button>
                            <Button
                                color="success"
                                disabled={loading}
                                onClick={ () => handleDecision(true) }
                                size="small"
                                startIcon={ <ThumbUpIcon /> }>
                                Approve
                            </Button>
                        </CardActions>
                    </> }
            </Stack>
        </Paper>
    );
}
