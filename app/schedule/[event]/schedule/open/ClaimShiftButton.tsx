// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Button from '@mui/material/Button';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import Typography from '@mui/material/Typography';

import { IconBadge } from '../../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';

import { claimOpenShift } from './OpenShiftActions';

/**
 * Props accepted by `<ClaimShiftButton>`.
 */
interface ClaimShiftButtonProps {
    eventSlug: string;
    fullTime: string;
    scheduleId: number;
    teamName: string;
    title: string;
}

/**
 * Renders the "Claim" pill button and its responsive confirmation drawer (mobile) / dialog
 * (desktop) for picking up an open shift.
 */
export function ClaimShiftButton(props: ClaimShiftButtonProps) {
    const { eventSlug, fullTime, scheduleId, teamName, title } = props;

    const [ open, setOpen ] = useState(false);

    const handleClaim = async () => {
        return claimOpenShift({
            event: eventSlug,
            scheduleId,
        });
    };

    return (
        <>
            <Button
                onClick={() => setOpen(true)}
                size="small"
                variant="contained"
                sx={{
                    flexShrink: 0,
                    minWidth: 0,
                    px: 1.75,
                }}>
                Claim
            </Button>

            <ResponsiveConfirmationDialog
                action={handleClaim}
                confirmColor="primary"
                confirmLabel="Claim shift"
                icon={
                    <IconBadge size="sm" tone="secondary">
                        <EventAvailableOutlinedIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setOpen(false)}
                open={open}
                title="Claim this shift?">
                <Typography color="textSecondary" variant="body2">
                    You’re picking up <strong>{title}</strong> for {teamName} ({fullTime}). It’ll
                    land on your schedule straight away. Thank you for stepping in!
                </Typography>
            </ResponsiveConfirmationDialog>
        </>
    );
}
