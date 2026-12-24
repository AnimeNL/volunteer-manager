// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import Stack from '@mui/material/Stack';

import { copyShiftLink, shareShiftLink, toAbsoluteScheduleUrl, useCanWebShare }
    from '../../volunteers/shareShiftLink';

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
    const canWebShare = useCanWebShare();
    const [ copied, setCopied ] = useState(false);
    const [ error, setError ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    const absoluteSwapUrl = toAbsoluteScheduleUrl(swapUrl);

    async function handleCopy() {
        if (await copyShiftLink(absoluteSwapUrl))
            setCopied(true);
        else
            setError('Unable to copy link automatically.');
    }

    async function handleShare() {
        const result = await shareShiftLink({
            title: `Shift swap with ${targetName}`,
            text: `Swap invite for ${title}`,
            url: absoluteSwapUrl,
        });
        if (result === 'copied')
            setCopied(true);
        else if (result === 'failed')
            setError('Unable to share link automatically.');
    }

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
                        onClick={handleShare}
                        startIcon={ <ShareOutlinedIcon fontSize="small" /> }
                        variant="contained">
                        Share
                    </Button> }
                <Button
                    onClick={handleCopy}
                    startIcon={ <ContentCopyIcon fontSize="small" /> }
                    variant={canWebShare ? 'outlined' : 'contained'}>
                    { copied ? 'Link copied' : 'Copy link' }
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
