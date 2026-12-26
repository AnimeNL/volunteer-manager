// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Collapse from '@mui/material/Collapse';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ServerActionResult } from '@lib/serverAction';
import type { ShiftOfferStatus } from './VolunteerDirectory';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { toAbsoluteScheduleUrl, useShiftLinkShare } from './shareShiftLink';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { cancelShiftOffer } from './VolunteerShiftOfferActions';

type ShiftStatusBannerTone = 'accent' | 'warning';

/**
 * Props accepted by `<ShiftStatusBanner>`.
 */
interface ShiftStatusBannerProps {
    cancelConfirm: {
        confirmLabel: string;
        description: React.ReactNode;
        title: string;
    };
    cancelToast?: { key?: string; message: string };
    description: string;
    heading: string;
    icon: React.ReactNode;
    onCancel: () => Promise<ServerActionResult>;
    share?: {
        copyText: string;
        errorMessage?: string;
        payload: { text?: string; title: string; url: string };
    };
    tone: ShiftStatusBannerTone;
}

/**
 * Shared tonal status banner rendered inside a volunteer's shift details for pending/approved
 * shift offers and pending outgoing swap invites.
 */
export function ShiftStatusBanner(props: ShiftStatusBannerProps) {
    const {
        cancelConfirm, cancelToast, description, heading, icon, onCancel, share, tone,
    } = props;

    const { showToast } = useScheduleToast();
    const [ confirmOpen, setConfirmOpen ] = useState(false);
    const { canWebShare, copied, copy, error, setError, share: shareLink } = useShiftLinkShare();

    async function handleCancel(): Promise<ServerActionResult> {
        const response = await onCancel();
        if (response.success && cancelToast) {
            showToast({
                durationMs: 2500,
                key: cancelToast.key,
                message: cancelToast.message,
                tone: 'success',
            });
        }

        return response;
    }

    return (
        <Stack spacing={1}>
            <BannerRoot spacing={1} tone={tone}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                    {icon}
                    <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                        <Typography color="inherit" sx={{ fontWeight: 600 }} variant="caption">
                            {heading}
                        </Typography>
                        <Typography
                            color="inherit"
                            sx={{ opacity: 0.9 }}
                            variant="caption">
                            {description}
                        </Typography>
                    </Stack>
                </Stack>
                <Stack direction="row" spacing={1} useFlexGap sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    pl: { sm: 3.75 },
                }}>
                    { !!share && canWebShare &&
                        <BannerButton
                            onClick={() => void shareLink(share.payload, share.errorMessage)}
                            size="small"
                            startIcon={ <ShareOutlinedIcon fontSize="inherit" /> }
                            tone={tone}>
                            Share
                        </BannerButton> }
                    { !!share &&
                        <BannerButton
                            onClick={() => void copy(share.copyText)}
                            size="small"
                            tone={tone}>
                            { copied ? 'Copied' : 'Copy link' }
                        </BannerButton> }
                    <BannerButton
                        onClick={() => setConfirmOpen(true)}
                        size="small"
                        sx={{ ml: { sm: 'auto' } }}
                        tone={tone}>
                        Cancel
                    </BannerButton>
                </Stack>
            </BannerRoot>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
            <ResponsiveConfirmationDialog
                action={handleCancel}
                confirmColor="error"
                confirmLabel={cancelConfirm.confirmLabel}
                icon={
                    <IconBadge size="sm" tone="error">
                        <CancelOutlinedIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setConfirmOpen(false)}
                open={confirmOpen}
                title={cancelConfirm.title}>
                <Typography color="textSecondary" variant="body2">
                    {cancelConfirm.description}
                </Typography>
            </ResponsiveConfirmationDialog>
        </Stack>
    );
}

/**
 * Client wrapper rendering `<ShiftStatusBanner>` for pending or approved shift offers so Server
 * Components (`<VolunteerShiftDetails>`) do not pass action closures across the RSC boundary.
 */
export function VolunteerShiftOfferBanner(props: {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    offerStatus: ShiftOfferStatus;
    title: string;
}) {
    const { assignmentId, eventSlug, fullTime, offerStatus, title } = props;
    const isPending = offerStatus === 'pending';
    const shareMessage = fullTime
        ? `Can anyone cover my ${title} shift (${fullTime})?`
        : `Can anyone cover my ${title} shift?`;
    const shareUrl = toAbsoluteScheduleUrl(getSchedulePath(eventSlug, '/schedule/open'));

    return (
        <ShiftStatusBanner
            cancelConfirm={{
                confirmLabel: 'Cancel offer',
                description: (
                    <>
                        You’ll keep <strong>{title}</strong>
                        {fullTime ? ` (${fullTime})` : ''} on your schedule and remove it from
                        open cover.
                    </>
                ),
                title: 'Cancel shift offer?',
            }}
            cancelToast={{
                key: `shift-offer-${assignmentId}`,
                message: 'Shift offer cancelled',
            }}
            description={isPending
                ? 'A lead will reach out soon. You’re still expected to work this shift until ' +
                    'it’s reassigned.'
                : 'Your shift is open for cover, but you’re still expected to work it until ' +
                    'someone claims it.'}
            heading={isPending ? 'Waiting for lead approval' : 'Open for cover'}
            icon={isPending
                ? <ScheduleOutlinedIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} />
                : <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} />}
            onCancel={() => cancelShiftOffer({ event: eventSlug, scheduleId: assignmentId })}
            share={!isPending ? {
                copyText: `${shareMessage} ${shareUrl}`,
                errorMessage: 'Unable to share this shift automatically.',
                payload: {
                    title: `Cover needed: ${title}`,
                    text: shareMessage,
                    url: shareUrl,
                },
            } : undefined}
            tone="warning" />
    );
}

const BannerRoot = styled(Stack, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: ShiftStatusBannerTone }>(({ theme, tone }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: tone === 'warning'
            ? mixColor(palette.warning.main, 14, palette.m3.sheet)
            : palette.m3.tileAccentC.background,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: tone === 'warning' ? palette.warning.main : palette.m3.tileAccentC.text,
        padding: theme.spacing(1.25, 1.5),
    };
});

const BannerButton = styled(Button, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: ShiftStatusBannerTone }>(({ theme, tone }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...theme.typography.caption,
        backgroundColor: tone === 'warning'
            ? mixColor(palette.warning.main, 22)
            : palette.m3.tileAccentC.iconBackground,
        color: tone === 'warning' ? palette.warning.main : palette.m3.tileAccentC.text,
        flexShrink: 0,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.5),
        '&:hover': tone === 'warning'
            ? { backgroundColor: mixColor(palette.warning.main, 32) }
            : { opacity: 0.9 },
        [theme.breakpoints.down('sm')]: {
            flex: 1,
        },
    };
});
