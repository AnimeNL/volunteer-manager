// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';

import { ActionPillButton } from '../components/ActionPillButton';
import { ConfirmActionButton } from '../components/ConfirmActionButton';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { offerShift } from './VolunteerShiftOfferActions';

/**
 * Props accepted by `<VolunteerShiftOfferButton>`.
 */
interface VolunteerShiftOfferButtonProps {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    requiresOfferApproval?: boolean;
    teamName?: string;
    title: string;
    tone?: 'accent' | 'surface';
}

/**
 * Compact tonal pill button allowing a volunteer to offer an assigned future shift to others on
 * their team without a trade, opening a confirmation dialog before submitting.
 */
export function VolunteerShiftOfferButton(props: VolunteerShiftOfferButtonProps) {
    const {
        assignmentId, eventSlug, fullTime, requiresOfferApproval = false,
        teamName, title, tone = 'surface',
    } = props;

    const { showToast } = useScheduleToast();
    const toastKey = `shift-offer-${assignmentId}`;

    async function handleOffer() {
        const response = await offerShift({ event: eventSlug, scheduleId: assignmentId });
        if (response.success) {
            showToast({
                durationMs: 2500,
                key: toastKey,
                message: requiresOfferApproval
                    ? 'Shift offer sent for lead approval'
                    : 'Shift offered on Open shifts',
                tone: 'success',
            });
        }

        return response;
    }

    const renderTrigger = tone === 'accent'
        ? (openDialog: () => void) => (
            <ActionPillButton
                endIcon={ <ChevronRightIcon fontSize="small" sx={{ ml: -0.5 }} /> }
                onClick={openDialog}
                size="small"
                sx={{
                    bgcolor: 'm3.tileAccentD.iconBackground',
                    color: 'm3.tileAccentD.text',
                    '&:hover': { bgcolor: 'm3.tileAccentD.iconBackground', opacity: 0.9 },
                }}>
                Offer
            </ActionPillButton>
        )
        : undefined;

    return (
        <ConfirmActionButton
            action={handleOffer}
            confirmColor="primary"
            confirmLabel="Offer shift"
            icon={ <SwapHorizIcon fontSize="small" /> }
            label="Offer"
            renderTrigger={renderTrigger}
            startIcon={ <SwapHorizIcon fontSize="small" /> }
            title="Offer this shift?">
            <Stack spacing={1.5} useFlexGap>
                <Typography color="textSecondary" variant="body2">
                    You’re offering <strong>{title}</strong>{fullTime ? ` (${fullTime})` : ''} to
                    others{teamName ? ` on ${teamName}` : ''} without a trade.
                </Typography>
                <Typography color="textSecondary" variant="body2">
                    { !!requiresOfferApproval &&
                        'A team lead will review your offer before it appears on Open shifts. ' }
                    { !requiresOfferApproval &&
                        'Your shift will immediately appear on Open shifts for a teammate to ' +
                        'claim. ' }
                    You’re still on the hook until someone claims it, and team leads may re-book
                    that time if required.
                </Typography>
            </Stack>
        </ConfirmActionButton>
    );
}
