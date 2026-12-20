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
import { ShiftSwapResponseActions } from './ShiftSwapResponseActions';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatTimeRange, toEventTime } from '../../lib/programTime';
import { getSchedulePath } from '../../lib/navigationTypes';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { tScheduleSwaps } from '@lib/database';

import { kIconBadgeSmBorderRadiusPx } from '../../Constants';
import { kScheduleSwapStatus } from '@lib/database';

function ShiftSummaryTile(props: { highlight?: boolean; label: string; time: string; title: string }) {
    return (
        <Grid size={{ xs: 12, md: 6 }}>
            <Stack spacing={0.5} sx={{
                bgcolor: 'm3.sheet',
                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                outline: props.highlight ? '1.5px solid' : undefined,
                outlineColor: props.highlight ? 'primary.main' : undefined,
                px: 1.5,
                py: 1.25,
            }}>
                <Typography color={props.highlight ? 'primary' : 'textSecondary'} variant="overline">
                    {props.label}
                </Typography>
                <Typography sx={{ fontWeight: 600 }} variant="body2">{props.title}</Typography>
                <Typography color="textSecondary" variant="caption">{props.time}</Typography>
            </Stack>
        </Grid>
    );
}

/**
 * Recipient confirmation page for a shareable shift-swap invite link, bound strictly to
 * `targetUserId`.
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
            targetScheduleId: tScheduleSwaps.targetScheduleId,
            targetUserId: tScheduleSwaps.targetUserId,
        })
        .executeSelectNoneOrOne();

    if (!swap || swap.targetUserId !== user.id)
        notFound();

    const requesterName =
        eventState.volunteers.getVolunteer(swap.requesterUserId)?.name ?? 'your teammate';
    const req = eventState.shifts.getAssignment(swap.requesterScheduleId);
    const tgt = eventState.shifts.getAssignment(swap.targetScheduleId);
    const reqShift = req ? eventState.shifts.getShift(req.shiftId) : undefined;
    const tgtShift = tgt ? eventState.shifts.getShift(tgt.shiftId) : undefined;

    const nowMs = currentTime.epochMilliseconds;
    const isActionable = swap.status === kScheduleSwapStatus.Pending &&
        !!req && !!tgt && !!reqShift && !!tgtShift &&
        req.userId === swap.requesterUserId && tgt.userId === swap.targetUserId &&
        req.startMs > nowMs && tgt.startMs > nowMs;

    const statusAlert = swap.status === kScheduleSwapStatus.Accepted
        ? {
            severity: 'success' as const,
            title: 'Shifts swapped',
            body: `You and ${requesterName} have swapped shifts. Both schedules and calendar feeds have been updated.`,
        }
        : swap.status === kScheduleSwapStatus.Declined
            ? {
                severity: 'info' as const,
                title: 'Swap declined',
                body: 'You declined this swap invite. Neither schedule has been changed.',
            }
            : swap.status === kScheduleSwapStatus.Cancelled
                ? {
                    severity: 'info' as const,
                    title: 'Swap cancelled',
                    body: `${requesterName} cancelled this swap invite. Neither schedule has been changed.`,
                }
                : {
                    severity: 'warning' as const,
                    title: 'Swap unavailable',
                    body: 'One of these shifts has already started or changed. Neither schedule has been modified.',
                };

    const formatShiftTime = (startMs: number, endMs: number) => formatTimeRange(
        toEventTime(startMs, eventState.timeZone),
        toEventTime(endMs, eventState.timeZone),
        { includeDay: true });

    return (
        <Page
            header={
                <Header
                    description={`Swap invite from ${requesterName}`}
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

            { isActionable &&
                <Card>
                    <CardContent>
                        <Stack spacing={2}>
                            <Typography color="textSecondary" variant="body2">
                                <strong>{requesterName}</strong> wants to trade shifts with you.
                                Accepting updates both schedules immediately.
                            </Typography>
                            <Grid container spacing={1.5}>
                                <ShiftSummaryTile
                                    label="You give up"
                                    time={formatShiftTime(tgt.startMs, tgt.endMs)}
                                    title={tgtShift.name} />
                                <ShiftSummaryTile
                                    highlight
                                    label="You take"
                                    time={formatShiftTime(req.startMs, req.endMs)}
                                    title={reqShift.name} />
                            </Grid>
                            <ShiftSwapResponseActions eventSlug={event.slug} token={token} />
                        </Stack>
                    </CardContent>
                </Card> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Shift swap', { event: 'event' });
