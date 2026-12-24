// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { ShiftDetailTile } from '../../volunteers/VolunteerShiftDetails';
import { ShiftSwapRequesterActions } from './ShiftSwapRequesterActions';
import { ShiftSwapResponseActions } from './ShiftSwapResponseActions';
import { ShiftSwapStore } from '../../volunteers/ShiftSwapStore';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatTimeRange, toEventTime } from '../../lib/programTime';
import { getSchedulePath } from '../../lib/navigationTypes';
import { getTeam } from '@lib/cache';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { kScheduleSwapStatus, tScheduleSwaps } from '@lib/database';

/**
 * Confirmation and status page for a shareable shift-swap invite link, visible strictly to the
 * requester and intended recipient.
 */
export default async function ScheduleShiftSwapPage(
    props: PageProps<'/schedule/[event]/swap/[token]'>)
{
    const { event: eventSlug, token } = await props.params;
    const [ { currentTime, event, eventState, user }, swapsEnabled ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSetting('schedule-enable-shift-swaps'),
    ]);

    if (!swapsEnabled || !eventState)
        notFound();

    const swap = await db.selectFrom(tScheduleSwaps)
        .where(tScheduleSwaps.swapToken.equals(token).and(tScheduleSwaps.eventId.equals(event.id)))
        .select({
            requesterScheduleId: tScheduleSwaps.requesterScheduleId,
            requesterUserId: tScheduleSwaps.requesterUserId,
            status: tScheduleSwaps.swapStatus,
            swapId: tScheduleSwaps.swapId,
            targetScheduleId: tScheduleSwaps.targetScheduleId,
            targetUserId: tScheduleSwaps.targetUserId,
            teamId: tScheduleSwaps.teamId,
        })
        .executeSelectNoneOrOne();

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
            body: isRequester
                ? `You and ${targetName} have swapped shifts. Both schedules and calendar feeds have been updated.`
                : `You and ${requesterName} have swapped shifts. Both schedules and calendar feeds have been updated.`,
        };
    } else if (swap.status === kScheduleSwapStatus.Declined) {
        statusAlert = {
            severity: 'info',
            title: 'Swap declined',
            body: isRequester
                ? `${targetName} declined this swap invite. Neither schedule has been changed.`
                : 'You declined this swap invite. Neither schedule has been changed.',
        };
    } else if (!swapActive) {
        statusAlert = {
            severity: 'warning',
            title: 'Swap unavailable',
            body: 'One of these shifts has already started or changed. Neither schedule has been modified.',
        };
    } else if (swap.status === kScheduleSwapStatus.Cancelled) {
        statusAlert = {
            severity: 'info',
            title: 'Swap cancelled',
            body: isRequester
                ? 'You cancelled this swap invite. Neither schedule has been changed.'
                : `${requesterName} cancelled this swap invite. Neither schedule has been changed.`,
        };
    } else {
        statusAlert = {
            severity: 'warning',
            title: 'Swap unavailable',
            body: 'One of these shifts has already started or changed. Neither schedule has been modified.',
        };
    }

    const domain = isRequester && isActionable ? (await getTeam(swap.teamId))?.domain : undefined;
    const swapPath = getSchedulePath(event.slug, `/swap/${token}`);
    const swapUrl = domain ? `https://${domain}${swapPath}` : swapPath;

    const formatShiftTime = (startMs: number, endMs: number) => formatTimeRange(
        toEventTime(startMs, eventState.timeZone),
        toEventTime(endMs, eventState.timeZone),
        { includeDay: true });

    const headerDescription = isRequester
        ? `Swap invite to ${targetName}`
        : `Swap invite from ${requesterName}`;

    return (
        <Page
            header={
                <Header
                    description={headerDescription}
                    icon={ <SwapHorizIcon /> }
                    title="Shift swap" />
            }>
            { !isActionable &&
                <>
                    <Alert severity={statusAlert.severity}>
                        <AlertTitle>{statusAlert.title}</AlertTitle>
                        {statusAlert.body}
                    </Alert>
                    <Button
                        component={Link}
                        href={getSchedulePath(event.slug, '/schedule')}
                        variant="contained">
                        Back to your schedule
                    </Button>
                </> }

            { isActionable && isRequester &&
                <Card>
                    <CardContent>
                        <Stack spacing={2}>
                            <Typography color="textSecondary" variant="body2">
                                Waiting for <strong>{targetName}</strong> to respond. Nothing
                                changes until they accept.
                            </Typography>
                            <Grid container spacing={1.5}>
                                <ShiftDetailTile halfWidth heading="You give up">
                                    <Typography sx={{ fontWeight: 600 }} variant="body2">
                                        {reqShift.name}
                                    </Typography>
                                    <Typography color="textSecondary" variant="caption">
                                        {formatShiftTime(req.startMs, req.endMs)}
                                    </Typography>
                                </ShiftDetailTile>
                                <ShiftDetailTile halfWidth heading="You take" highlight>
                                    <Typography sx={{ fontWeight: 600 }} variant="body2">
                                        {tgtShift.name}
                                    </Typography>
                                    <Typography color="textSecondary" variant="caption">
                                        {formatShiftTime(tgt.startMs, tgt.endMs)}
                                    </Typography>
                                </ShiftDetailTile>
                            </Grid>
                            <ShiftSwapRequesterActions
                                eventSlug={event.slug}
                                swapId={swap.swapId}
                                swapUrl={swapUrl}
                                targetName={targetName}
                                title={tgtShift.name} />
                        </Stack>
                    </CardContent>
                </Card> }

            { isActionable && isTarget &&
                <Card>
                    <CardContent>
                        <Stack spacing={2}>
                            <Typography color="textSecondary" variant="body2">
                                <strong>{requesterName}</strong> wants to trade shifts with you.
                                Accepting updates both schedules immediately.
                            </Typography>
                            <Grid container spacing={1.5}>
                                <ShiftDetailTile halfWidth heading="You give up">
                                    <Typography sx={{ fontWeight: 600 }} variant="body2">
                                        {tgtShift.name}
                                    </Typography>
                                    <Typography color="textSecondary" variant="caption">
                                        {formatShiftTime(tgt.startMs, tgt.endMs)}
                                    </Typography>
                                </ShiftDetailTile>
                                <ShiftDetailTile halfWidth heading="You take" highlight>
                                    <Typography sx={{ fontWeight: 600 }} variant="body2">
                                        {reqShift.name}
                                    </Typography>
                                    <Typography color="textSecondary" variant="caption">
                                        {formatShiftTime(req.startMs, req.endMs)}
                                    </Typography>
                                </ShiftDetailTile>
                            </Grid>
                            <ShiftSwapResponseActions eventSlug={event.slug} token={token} />
                        </Stack>
                    </CardContent>
                </Card> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Shift swap', { event: 'event' });
