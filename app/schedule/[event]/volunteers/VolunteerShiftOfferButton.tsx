// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftOfferStatus } from './VolunteerDirectory';
import { ActionPillButton } from '../components/ActionPillButton';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';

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
            <ActionPillButton
                disabled={!!offerStatus}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <SwapHorizIcon fontSize="small" /> }>
                Offer
            </ActionPillButton>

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
