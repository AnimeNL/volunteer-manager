// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useState } from 'react';

import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftOfferStatus } from './volunteerScheduleData';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

import { offerShift } from './VolunteerShiftOfferActions';

/**
 * Props accepted by `<VolunteerShiftOfferButton>`.
 */
interface VolunteerShiftOfferButtonProps {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    location?: string;
    offerStatus?: ShiftOfferStatus;
    title: string;
}

/**
 * Compact tonal pill button allowing a volunteer to offer an assigned future shift for lead
 * approval and reassignment. Stays labelled "Offer" and becomes disabled once an offer is
 * pending or approved.
 */
export function VolunteerShiftOfferButton(props: VolunteerShiftOfferButtonProps) {
    const { assignmentId, eventSlug, fullTime, location, offerStatus, title } = props;

    const [ open, setOpen ] = useState(false);

    const handleOffer = useCallback(async () => {
        return offerShift({
            event: eventSlug,
            scheduleId: assignmentId,
        });
    }, [ assignmentId, eventSlug ]);

    return (
        <>
            <Button
                disabled={!!offerStatus}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }
                sx={{
                    bgcolor: mixColor('var(--mui-palette-m3-sheet)', 45),
                    borderRadius: `${kPillBorderRadius}px`,
                    color: 'text.primary',
                    flexShrink: 0,
                    fontWeight: 500,
                    minWidth: 0,
                    px: 1.375,
                    py: 0.375,
                    textTransform: 'none',
                    typography: 'caption',
                    '&:hover': {
                        bgcolor: mixColor('var(--mui-palette-m3-sheet)', 65),
                    },
                    '&.Mui-disabled': {
                        bgcolor: mixColor('var(--mui-palette-m3-sheet)', 30),
                        color: 'text.disabled',
                    },
                }}>
                Offer
            </Button>

            <ResponsiveConfirmationDialog
                action={handleOffer}
                confirmColor="primary"
                confirmLabel="Offer shift"
                onClose={() => setOpen(false)}
                open={open}
                title="Offer this shift?">
                <Stack spacing={1.5} useFlexGap>
                    <Typography color="textSecondary" variant="body2">
                        You’re requesting to offer <strong>{title}</strong> for reassignment.
                    </Typography>
                    { (!!fullTime || !!location) &&
                        <Stack spacing={0.75} sx={{ bgcolor: 'm3.sheet', borderRadius: 1.5, p: 1.5 }}>
                            { !!fullTime &&
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ justifyContent: 'space-between' }}>
                                    <Typography color="textSecondary" variant="caption">
                                        Time
                                    </Typography>
                                    <Typography sx={{ fontWeight: 500 }} variant="caption">
                                        {fullTime}
                                    </Typography>
                                </Stack> }
                            { !!location &&
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ justifyContent: 'space-between' }}>
                                    <Typography color="textSecondary" variant="caption">
                                        Location
                                    </Typography>
                                    <Typography sx={{ fontWeight: 500 }} variant="caption">
                                        {location}
                                    </Typography>
                                </Stack> }
                        </Stack> }
                    <Typography color="textSecondary" variant="body2">
                        Offering a shift should be rare, and we expect you to pick up another shift
                        in return.
                    </Typography>
                    <Typography color="textSecondary" variant="body2">
                        A team lead will reach out to you soon. Once approved, the shift will be
                        opened for reassignment — until someone takes it, you remain assigned and
                        are expected to work it.
                    </Typography>
                </Stack>
            </ResponsiveConfirmationDialog>
        </>
    );
}
