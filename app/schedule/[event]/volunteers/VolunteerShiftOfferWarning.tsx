// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftOfferStatus } from './volunteerScheduleData';
import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx, kPillBorderRadius } from '../Constants';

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
    const [ loading, setLoading ] = useState(false);

    const handleCancel = useCallback(async () => {
        setError(undefined);
        setLoading(true);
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
        } finally {
            setLoading(false);
        }
    }, [ assignmentId, eventSlug, router ]);

    const isPending = offerStatus === 'pending';
    const heading = isPending
        ? 'Waiting for lead approval'
        : 'Approved — awaiting reassignment';
    const description = isPending
        ? 'A lead will reach out soon. You’re still expected to work this shift until it’s ' +
            'reassigned.'
        : 'Your shift is open for cover, but you’re still expected to work it until someone ' +
            'claims it.';

    return (
        <Stack>
            <Stack
                direction="row"
                spacing={1.5}
                sx={{
                    alignItems: 'center',
                    bgcolor: mixColor(
                        'var(--mui-palette-warning-main)', 14, 'var(--mui-palette-m3-sheet)'),
                    borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                    color: 'warning.main',
                    justifyContent: 'space-between',
                    px: 1.5,
                    py: 1.25,
                }}>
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
                <Button
                    disabled={loading}
                    onClick={handleCancel}
                    size="small"
                    sx={{
                        bgcolor: mixColor('var(--mui-palette-warning-main)', 22),
                        borderRadius: `${kPillBorderRadius}px`,
                        color: 'warning.main',
                        flexShrink: 0,
                        fontWeight: 600,
                        minWidth: 0,
                        px: 1.5,
                        py: 0.375,
                        textTransform: 'none',
                        typography: 'caption',
                        '&:hover': {
                            bgcolor: mixColor('var(--mui-palette-warning-main)', 32),
                        },
                    }}>
                    Cancel
                </Button>
            </Stack>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)} sx={{ mt: 1 }}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}
