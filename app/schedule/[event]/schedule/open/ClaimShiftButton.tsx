// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useState } from 'react';

import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';

import { kPillBorderRadius } from '../../Constants';

import { claimOpenShift } from './OpenShiftActions';

/**
 * Props accepted by `<ClaimShiftButton>`.
 */
interface ClaimShiftButtonProps {
    eventSlug: string;
    fullTime: string;
    location?: string;
    scheduleId: number;
    teamName: string;
    title: string;
}

/**
 * Renders the "Claim" pill button and its responsive confirmation drawer (mobile) / dialog
 * (desktop) for picking up an open shift.
 */
export function ClaimShiftButton(props: ClaimShiftButtonProps) {
    const { eventSlug, fullTime, location, scheduleId, teamName, title } = props;

    const [ open, setOpen ] = useState(false);

    const handleClaim = useCallback(async () => {
        return claimOpenShift({
            event: eventSlug,
            scheduleId,
        });
    }, [ eventSlug, scheduleId ]);

    return (
        <>
            <Button
                onClick={() => setOpen(true)}
                size="small"
                variant="contained"
                sx={{
                    borderRadius: `${kPillBorderRadius}px`,
                    flexShrink: 0,
                    fontWeight: 600,
                    minWidth: 0,
                    px: 1.75,
                    textTransform: 'none',
                }}>
                Claim
            </Button>

            <ResponsiveConfirmationDialog
                action={handleClaim}
                confirmColor="primary"
                confirmLabel="Claim shift"
                onClose={() => setOpen(false)}
                open={open}
                title="Claim this shift?">
                <Stack spacing={1.5} useFlexGap>
                    <Typography color="textSecondary" variant="body2">
                        You’re about to pick up <strong>{title}</strong> for {teamName}.
                    </Typography>
                    <Stack spacing={0.75} sx={{ bgcolor: 'm3.sheet', borderRadius: 1.5, p: 1.5 }}>
                        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                            <Typography color="textSecondary" variant="caption">
                                Time
                            </Typography>
                            <Typography sx={{ fontWeight: 500 }} variant="caption">
                                {fullTime}
                            </Typography>
                        </Stack>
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
                    </Stack>
                    <Typography color="textSecondary" variant="body2">
                        This shift will be added to your schedule right away.
                    </Typography>
                </Stack>
            </ResponsiveConfirmationDialog>
        </>
    );
}
