// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import Collapse from '@mui/material/Collapse';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';

import { toAbsoluteScheduleUrl, useShiftLinkShare } from '../../volunteers/shareShiftLink';

import { cancelShiftSwap } from '../../volunteers/VolunteerShiftSwapActions';

/**
 * Props accepted by `<ShiftSwapRequesterActions>`.
 */
interface ShiftSwapRequesterActionsProps {
    eventSlug: string;
    swapId: number;
    swapUrl: string;
    targetName: string;
    title: string;
}

/**
 * Action bar rendered when the swap requester opens their own pending `/swap/[token]` link,
 * allowing them to share, copy, or cancel the invite without hitting a 404.
 */
export function ShiftSwapRequesterActions(props: ShiftSwapRequesterActionsProps) {
    const { eventSlug, swapId, swapUrl, targetName, title } = props;

    const router = useRouter();
    const { canWebShare, copied, copy, error, setError, share } = useShiftLinkShare();
    const [ loading, startTransition ] = useTransition();

    const absoluteSwapUrl = toAbsoluteScheduleUrl(swapUrl);

    function handleCancel() {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await cancelShiftSwap({ event: eventSlug, swapId });
                if (response.success)
                    router.refresh();
                else
                    setError(response.error ?? 'Unable to cancel this swap invite.');
            } catch {
                setError('Unable to cancel this swap invite.');
            }
        });
    }

    return (
        <Stack spacing={1.25}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }} useFlexGap>
                { canWebShare &&
                    <Button
                        onClick={() => void share({
                            title: `Shift swap with ${targetName}`,
                            text: `Swap invite for ${title}`,
                            url: absoluteSwapUrl,
                        })}
                        startIcon={ <ShareOutlinedIcon fontSize="small" /> }
                        variant="contained">
                        Share
                    </Button> }
                <Button
                    color={canWebShare ? 'secondary' : 'primary'}
                    onClick={() => void copy(absoluteSwapUrl)}
                    startIcon={
                        copied
                            ? <CheckIcon fontSize="small" />
                            : <ContentCopyOutlinedIcon fontSize="small" />
                    }
                    variant="contained">
                    { copied ? 'Copied' : 'Copy link' }
                </Button>
                <Button
                    color="warning"
                    disabled={loading}
                    loading={loading}
                    onClick={handleCancel}
                    variant="text">
                    Cancel invite
                </Button>
            </Stack>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}
