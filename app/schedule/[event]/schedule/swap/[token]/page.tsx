// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import { ConfirmActionButton } from '../../../components/ConfirmActionButton';
import { Header } from '../../../components/Header';
import { Page } from '../../../components/Page';
import { ShareLinkActions } from '../../../volunteers/ShareLinkActions';
import { ShiftSwapResponseActions } from './ShiftSwapResponseActions';
import { ShiftSwapStore } from '../../../volunteers/ShiftSwapStore';
import { ShiftSwapTiles } from '../../../volunteers/ShiftDetailTile';
import { createScheduleMetadataFn } from '../../../lib/generateScheduleMetadata';
import { formatTimeRange, toEventTime } from '../../../lib/programTime';
import { getSchedulePath } from '../../../lib/navigationTypes';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../../lib/access';
import { resolveTeamScheduleUrl } from '../../../volunteers/shiftMutationDb';

import { kScheduleSwapStatus } from '@lib/database';

import { cancelShiftSwap } from '../../../volunteers/VolunteerShiftSwapActions';

/**
 * Confirmation and status page for a shareable shift-swap invite link, visible strictly to the
 * requester and intended recipient.
 */
export default async function ScheduleShiftSwapPage(
    props: PageProps<'/schedule/[event]/schedule/swap/[token]'>)
{
    const { event: eventSlug, token } = await props.params;
    const [ { currentTime, event, eventState, user }, swapsEnabled ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSetting('schedule-enable-shift-swaps'),
    ]);

    if (!swapsEnabled || !eventState)
        notFound();

    const swap = await ShiftSwapStore.getByToken(event.id, token);

    if (!swap)
        notFound();

    const isRequester = swap.requesterUserId === user.id;
    const isTarget = swap.targetUserId === user.id;
    if (!isRequester && !isTarget)
        notFound();

    const requesterName =
        eventState.volunteers.getVolunteer(swap.requesterUserId)?.name ?? 'your teammate';
    const targetName =
        eventState.volunteers.getVolunteer(swap.targetUserId)?.name ?? 'your teammate';
    const req = eventState.shifts.getAssignment(swap.requesterScheduleId);
    const tgt = eventState.shifts.getAssignment(swap.targetScheduleId);
    const reqShift = req ? eventState.shifts.getShift(req.shiftId) : undefined;
    const tgtShift = tgt ? eventState.shifts.getShift(tgt.shiftId) : undefined;

    const swapStore = new ShiftSwapStore(event, eventState, currentTime.epochMilliseconds);
    const swapActive = swapStore.isPendingSwapActive(swap);
    const isActionable = swap.status === kScheduleSwapStatus.Pending &&
        !!req && !!tgt && !!reqShift && !!tgtShift && swapActive;

    let statusAlert: { body: string; severity: 'info' | 'success' | 'warning'; title: string };
    if (swap.status === kScheduleSwapStatus.Accepted) {
        statusAlert = {
            severity: 'success',
            title: 'Shifts swapped',
            body: `You and ${isRequester ? targetName : requesterName} have swapped shifts. ` +
                'Both schedules and calendar feeds have been updated.',
        };
    } else if (swap.status === kScheduleSwapStatus.Declined) {
        statusAlert = {
            severity: 'info',
            title: 'Swap declined',
            body: (isRequester ? `${targetName} declined` : 'You declined') +
                ' this swap invite. Neither schedule has been changed.',
        };
    } else if (swap.status === kScheduleSwapStatus.Cancelled) {
        statusAlert = {
            severity: 'info',
            title: 'Swap cancelled',
            body: (isRequester ? 'You cancelled' : `${requesterName} cancelled`) +
                ' this swap invite. Neither schedule has been changed.',
        };
    } else {
        statusAlert = {
            severity: 'warning',
            title: 'Swap unavailable',
            body: 'One of these shifts has already started or changed. Neither schedule has been modified.',
        };
    }

    const swapUrl = isRequester && isActionable
        ? await resolveTeamScheduleUrl(swap.teamId, event.slug, `/schedule/swap/${token}`)
        : '';

    const formatShiftTime = (startMs: number, endMs: number) => formatTimeRange(
        toEventTime(startMs, eventState.timeZone),
        toEventTime(endMs, eventState.timeZone),
        { includeDay: true });

    const scheduleHref = getSchedulePath(event.slug, '/schedule');
    const giveUp = isActionable
        ? (isRequester
            ? { name: reqShift.name, startMs: req.startMs, endMs: req.endMs }
            : { name: tgtShift.name, startMs: tgt.startMs, endMs: tgt.endMs })
        : undefined;
    const take = isActionable
        ? (isRequester
            ? { name: tgtShift.name, startMs: tgt.startMs, endMs: tgt.endMs }
            : { name: reqShift.name, startMs: req.startMs, endMs: req.endMs })
        : undefined;

    return (
        <Page
            header={
                <Header
                    description={isRequester
                        ? `Swap invite to ${targetName}`
                        : `Swap invite from ${requesterName}`}
                    icon={ <SwapHorizIcon /> }
                    parent={{ href: scheduleHref, label: 'Your schedule' }}
                    title="Shift swap" />
            }>
            { !isActionable &&
                <>
                    <Alert severity={statusAlert.severity}>
                        <AlertTitle>{statusAlert.title}</AlertTitle>
                        {statusAlert.body}
                    </Alert>
                    <Button component={Link} href={scheduleHref} variant="contained">
                        Back to your schedule
                    </Button>
                </> }

            { !!giveUp && !!take &&
                <Card>
                    <CardContent>
                        <Stack spacing={2}>
                            { isRequester &&
                                <Typography color="textSecondary" variant="body2">
                                    Waiting for <strong>{targetName}</strong> to respond.
                                    Nothing changes until they accept.
                                </Typography> }
                            { !isRequester &&
                                <Typography color="textSecondary" variant="body2">
                                    <strong>{requesterName}</strong> wants to trade shifts with
                                    you. Accepting updates both schedules immediately.
                                </Typography> }
                            <ShiftSwapTiles
                                giveUp={{
                                    time: formatShiftTime(giveUp.startMs, giveUp.endMs),
                                    title: giveUp.name,
                                }}
                                take={{
                                    time: formatShiftTime(take.startMs, take.endMs),
                                    title: take.name,
                                }} />
                            { isRequester &&
                                <ShareLinkActions
                                    extraAction={
                                        <ConfirmActionButton
                                            action={cancelShiftSwap.bind(
                                                null, { event: event.slug, swapId: swap.swapId })}
                                            color="warning"
                                            confirmColor="error"
                                            confirmLabel="Cancel invite"
                                            icon={ <CancelOutlinedIcon fontSize="small" /> }
                                            iconTone="error"
                                            label="Cancel invite"
                                            size="medium"
                                            successToast={{
                                                key: `shift-swap-${swap.swapId}`,
                                                message: 'Swap invite cancelled',
                                            }}
                                            title="Cancel swap invite?"
                                            variant="text">
                                            <Typography color="textSecondary" variant="body2">
                                                Your swap link with <strong>{targetName}</strong>
                                                {' '}will stop working and neither schedule will
                                                change.
                                            </Typography>
                                        </ConfirmActionButton>
                                    }
                                    sharePayload={{
                                        text: `Swap invite for ${take.name}`,
                                        title: `Shift swap with ${targetName}`,
                                        url: swapUrl,
                                    }} /> }
                            { !isRequester &&
                                <ShiftSwapResponseActions
                                    eventSlug={event.slug}
                                    requesterName={requesterName}
                                    token={token} /> }
                        </Stack>
                    </CardContent>
                </Card> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Shift swap', { event: 'event' });
