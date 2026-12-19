// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ShiftOfferStatus } from './VolunteerDirectory';
import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

import { cancelShiftOffer } from './VolunteerShiftOfferActions';

/**
 * Props accepted by `<VolunteerShiftOfferWarning>`.
 */
interface VolunteerShiftOfferWarningProps {
    assignmentId: number;
    eventSlug: string;
    offerStatus: ShiftOfferStatus;
}

/**
 * Displays the Layout 2 two-step warm-amber tonal card inside an offered shift's details, paired
 * with a Style 1 warm-amber tonal "Cancel" pill button.
 */
export function VolunteerShiftOfferWarning(props: VolunteerShiftOfferWarningProps) {
    const { assignmentId, eventSlug, offerStatus } = props;

    const router = useRouter();
    const [ error, setError ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    function handleCancel() {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await cancelShiftOffer({
                    event: eventSlug,
                    scheduleId: assignmentId,
                });
                if (response.success)
                    router.refresh();
                else
                    setError(response.error ?? 'Unable to cancel this shift offer.');
            } catch {
                setError('Unable to cancel this shift offer.');
            }
        });
    }

    const isPending = offerStatus === 'pending';
    const heading = isPending
        ? 'Waiting for lead approval'
        : 'Open for cover';
    const description = isPending
        ? 'A lead will reach out soon. You’re still expected to work this shift until it’s ' +
            'reassigned.'
        : 'Your shift is open for cover, but you’re still expected to work it until someone ' +
            'claims it.';

    return (
        <Stack>
            <WarningBanner direction="row" spacing={1.5}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                    { isPending &&
                        <ScheduleOutlinedIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} /> }
                    { !isPending &&
                        <SwapHorizIcon fontSize="small" sx={{ flexShrink: 0, mt: 0.125 }} /> }
                    <Stack spacing={0.25} sx={{ minWidth: 0 }}>
                        <Typography color="inherit" sx={{ fontWeight: 600 }} variant="caption">
                            {heading}
                        </Typography>
                        <Typography
                            color="inherit"
                            sx={{ lineHeight: 1.35, opacity: 0.9 }}
                            variant="caption">
                            {description}
                        </Typography>
                    </Stack>
                </Stack>
                <CancelOfferButton disabled={loading} onClick={handleCancel} size="small">
                    Cancel
                </CancelOfferButton>
            </WarningBanner>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)} sx={{ mt: 1 }}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}

const WarningBanner = styled(Stack)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.warning.main, 14, palette.m3.sheet),
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.warning.main,
        justifyContent: 'space-between',
        padding: theme.spacing(1.25, 1.5),
    };
});

const CancelOfferButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...theme.typography.caption,
        backgroundColor: mixColor(palette.warning.main, 22),
        color: palette.warning.main,
        flexShrink: 0,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.5),
        '&:hover': { backgroundColor: mixColor(palette.warning.main, 32) },
    };
});
