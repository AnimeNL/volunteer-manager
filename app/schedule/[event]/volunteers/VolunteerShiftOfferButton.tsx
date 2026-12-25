// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Button, { buttonClasses } from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ShiftOfferStatus } from './VolunteerDirectory';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { mixColor } from '../lib/scheduleStyles';

import { offerShift } from './VolunteerShiftOfferActions';

/**
 * Props accepted by `<VolunteerShiftOfferButton>`.
 */
interface VolunteerShiftOfferButtonProps {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    offerStatus?: ShiftOfferStatus;
    requiresOfferApproval?: boolean;
    title: string;
}

/**
 * Compact tonal pill button allowing a volunteer to offer an assigned future shift for lead
 * approval and reassignment. Stays labelled "Offer" and becomes disabled once an offer is
 * pending or approved.
 */
export function VolunteerShiftOfferButton(props: VolunteerShiftOfferButtonProps) {
    const {
        assignmentId, eventSlug, fullTime, offerStatus, requiresOfferApproval = false, title,
    } = props;

    const [ open, setOpen ] = useState(false);

    const handleOffer = async () => {
        return offerShift({
            event: eventSlug,
            scheduleId: assignmentId,
        });
    };

    return (
        <>
            <ShiftActionPillButton
                disabled={!!offerStatus}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                Offer
            </ShiftActionPillButton>

            <ResponsiveConfirmationDialog
                action={handleOffer}
                confirmColor="primary"
                confirmLabel="Offer shift"
                icon={
                    <IconBadge size="sm" tone="secondary">
                        <SwapHorizIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setOpen(false)}
                open={open}
                title="Offer this shift?">
                <Stack spacing={1.5} useFlexGap>
                    <Typography color="textSecondary" variant="body2">
                        You’re offering <strong>{title}</strong>{fullTime ? ` (${fullTime})` : ''} for
                        reassignment. Offering a shift should be rare, and we do count on you to
                        pick up another one in return.
                    </Typography>
                    { !!requiresOfferApproval &&
                        <Typography color="textSecondary" variant="body2">
                            A team lead will be in touch soon. Once approved, it’ll open up for
                            someone else to claim. Until then, it’s still yours (no disappearing
                            acts!).
                        </Typography> }
                    { !requiresOfferApproval &&
                        <Typography color="textSecondary" variant="body2">
                            Your shift will immediately open up for a teammate to claim. Until
                            someone takes it, it’s still yours (no disappearing acts!).
                        </Typography> }
                </Stack>
            </ResponsiveConfirmationDialog>
        </>
    );
}

/**
 * Compact tonal pill button shared by shift offer and swap actions.
 */
export const ShiftActionPillButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        ...theme.typography.caption,
        backgroundColor: mixColor(palette.m3.sheet, 45),
        color: palette.text.primary,
        flexShrink: 0,
        fontWeight: 500,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.375),
        '&:hover': { backgroundColor: mixColor(palette.m3.sheet, 65) },
        [`&.${buttonClasses.disabled}`]: {
            backgroundColor: mixColor(palette.m3.sheet, 30),
            color: palette.text.disabled,
        },
    };
});
