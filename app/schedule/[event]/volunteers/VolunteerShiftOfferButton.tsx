// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import type { ShiftOfferStatus } from './VolunteerDirectory';
import { ConfirmActionButton } from '../components/ConfirmActionButton';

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

    return (
        <ConfirmActionButton
            action={() => offerShift({ event: eventSlug, scheduleId: assignmentId })}
            confirmColor="primary"
            confirmLabel="Offer shift"
            disabled={!!offerStatus}
            icon={ <SwapHorizIcon fontSize="small" /> }
            label="Offer"
            startIcon={ <SwapHorizIcon fontSize="small" /> }
            title="Offer this shift?">
            <Stack spacing={1.5} useFlexGap>
                <Typography color="textSecondary" variant="body2">
                    You’re offering <strong>{title}</strong>{fullTime ? ` (${fullTime})` : ''} for
                    reassignment. Offering a shift should be rare, and we do count on you to pick
                    up another one in return.
                </Typography>
                { !!requiresOfferApproval &&
                    <Typography color="textSecondary" variant="body2">
                        A team lead will be in touch soon. Once approved, it’ll open up for someone
                        else to claim. Until then, it’s still yours (no disappearing acts!).
                    </Typography> }
                { !requiresOfferApproval &&
                    <Typography color="textSecondary" variant="body2">
                        Your shift will immediately open up for a teammate to claim. Until someone
                        takes it, it’s still yours (no disappearing acts!).
                    </Typography> }
            </Stack>
        </ConfirmActionButton>
    );
}
