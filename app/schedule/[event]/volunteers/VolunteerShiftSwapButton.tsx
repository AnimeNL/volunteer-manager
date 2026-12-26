// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { PendingShiftSwap } from './VolunteerDirectory';
import { ActionPillButton } from '../components/ActionPillButton';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ShareLinkActions } from './ShareLinkActions';
import { ShiftStatusBanner } from './ShiftStatusBanner';
import { ShiftSwapTiles } from './ShiftDetailTile';
import { getSchedulePath } from '../lib/navigationTypes';
import { toAbsoluteScheduleUrl } from './shareShiftLink';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { cancelShiftSwap, createShiftSwap } from './VolunteerShiftSwapActions';

/**
 * Props accepted by `<VolunteerShiftSwapButton>`.
 */
interface VolunteerShiftSwapButtonProps {
    eventSlug: string;
    requesterAssignmentId: number;
    requesterFullTime: string;
    requesterTitle: string;
    targetAssignmentId: number;
    targetFirstName: string;
    targetFullTime: string;
    targetName: string;
    targetTitle: string;
}

/**
 * Compact tonal pill button rendered on a teammate's available shift, opening a two-tile
 * confirmation dialog to create a shareable shift-swap invite link.
 */
export function VolunteerShiftSwapButton(props: VolunteerShiftSwapButtonProps) {
    const {
        eventSlug, requesterAssignmentId, requesterFullTime, requesterTitle,
        targetAssignmentId, targetFirstName, targetFullTime, targetName, targetTitle,
    } = props;

    const router = useRouter();
    const [ error, setError ] = useState<string | undefined>();
    const [ open, setOpen ] = useState(false);
    const [ swapUrl, setSwapUrl ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    function handleClose() {
        if (loading)
            return;

        setOpen(false);
        setError(undefined);
        if (swapUrl) {
            setSwapUrl(undefined);
            router.push(`${getSchedulePath(eventSlug, '/schedule')}?shift=${requesterAssignmentId}`);
            router.refresh();
        }
    }

    function handleCreate() {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await createShiftSwap({
                    event: eventSlug,
                    requesterScheduleId: requesterAssignmentId,
                    targetScheduleId: targetAssignmentId,
                });
                if (response.success && 'swapUrl' in response && response.swapUrl) {
                    setSwapUrl(response.swapUrl);
                } else {
                    setError(!response.success
                        ? response.error
                        : 'Unable to create this swap link.');
                }
            } catch {
                setError('Unable to create this swap link.');
            }
        });
    }

    const absoluteSwapUrl = swapUrl ? toAbsoluteScheduleUrl(swapUrl) : undefined;

    return (
        <>
            <ActionPillButton
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }
                sx={{ bgcolor: 'background.paper', '&:hover': { bgcolor: 'action.hover' } }}>
                Swap
            </ActionPillButton>

            <ResponsiveDialog
                additionalButtons={
                    !swapUrl &&
                    <Button
                        disabled={loading}
                        loading={loading}
                        onClick={handleCreate}
                        size="small"
                        variant="contained">
                        Create swap link
                    </Button>
                }
                closeLabel={swapUrl ? 'Done' : 'Cancel'}
                onClose={handleClose}
                open={open}
                title={swapUrl ? `Share swap link with ${targetName}` : `Swap with ${targetName}?`}>
                { !swapUrl &&
                    <Stack spacing={1.5} useFlexGap>
                        <ShiftSwapTiles
                            giveUp={{ time: requesterFullTime, title: requesterTitle }}
                            take={{ time: targetFullTime, title: targetTitle }} />
                        <Typography color="textSecondary" variant="caption">
                            No notification is sent automatically. Share the link with{' '}
                            {targetFirstName} to confirm (they’ll also see it on their Overview).
                            Nothing changes until they accept.
                        </Typography>
                    </Stack> }

                { !!absoluteSwapUrl &&
                    <Stack spacing={1.5} useFlexGap>
                        <Typography color="textSecondary" variant="body2">
                            Send this link to <strong>{targetName}</strong>. Only they can accept
                            it, and nothing changes until they do.
                        </Typography>
                        <Typography
                            component="div"
                            sx={{
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                color: 'primary.main',
                                fontFamily: 'monospace',
                                overflow: 'hidden',
                                px: 1.5,
                                py: 1,
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}
                            variant="caption">
                            {absoluteSwapUrl}
                        </Typography>
                        <ShareLinkActions
                            copyText={absoluteSwapUrl}
                            fullWidth
                            sharePayload={{
                                title: `Shift swap with ${targetFirstName}`,
                                text: `Swap invite for ${targetTitle} (${targetFullTime})`,
                                url: absoluteSwapUrl,
                            }} />
                    </Stack> }

                <Collapse in={!!error} unmountOnExit>
                    <Alert severity="error" onClose={() => setError(undefined)} sx={{ mt: 1.5 }}>
                        {error}
                    </Alert>
                </Collapse>
            </ResponsiveDialog>
        </>
    );
}

/**
 * Compact tonal banner rendered on the requester's own shift details when an outgoing swap invite
 * is pending, allowing them to re-copy the invite link or cancel it.
 */
export function VolunteerShiftSwapBanner(props: {
    eventSlug: string;
    pendingSwap: PendingShiftSwap;
}) {
    const { eventSlug, pendingSwap } = props;
    const absoluteSwapUrl = toAbsoluteScheduleUrl(pendingSwap.swapUrl);

    return (
        <ShiftStatusBanner
            cancelConfirm={{
                confirmLabel: 'Cancel invite',
                description: (
                    <>
                        Your swap link with <strong>{pendingSwap.targetName}</strong> will stop
                        working and neither schedule will change.
                    </>
                ),
                title: 'Cancel swap invite?',
            }}
            cancelToast={{
                key: `shift-swap-${pendingSwap.swapId}`,
                message: 'Swap invite cancelled',
            }}
            description={`Trading for ${pendingSwap.targetShiftLabel}. Until they accept, this ` +
                'shift is still yours.'}
            heading={`Swap invite pending with ${pendingSwap.targetName}`}
            icon={ <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} /> }
            onCancel={() => cancelShiftSwap({ event: eventSlug, swapId: pendingSwap.swapId })}
            share={{
                copyText: absoluteSwapUrl,
                payload: {
                    title: `Shift swap with ${pendingSwap.targetName}`,
                    text: `Trading for ${pendingSwap.targetShiftLabel}`,
                    url: absoluteSwapUrl,
                },
            }}
            tone="accent" />
    );
}
