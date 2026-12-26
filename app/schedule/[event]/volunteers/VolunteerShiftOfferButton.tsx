// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Button from '@mui/material/Button';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ConfirmActionButton } from '../components/ConfirmActionButton';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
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
    const [ open, setOpen ] = useState(false);

    async function handleOffer() {
        const response = await offerShift({ event: eventSlug, scheduleId: assignmentId });
        if (response.success) {
            showToast({
                durationMs: 2500,
                key: `shift-offer-${assignmentId}`,
                message: requiresOfferApproval
                    ? 'Shift offer sent for lead approval'
                    : 'Shift offered on Open shifts',
                tone: 'success',
            });
        }

        return response;
    }

    const dialogBody = (
        <Stack spacing={1.5} useFlexGap>
            <Typography color="textSecondary" variant="body2">
                You’re offering <strong>{title}</strong>{fullTime ? ` (${fullTime})` : ''} to
                others{teamName ? ` on ${teamName}` : ''} without a trade.
            </Typography>
            <Typography color="textSecondary" variant="body2">
                { !!requiresOfferApproval &&
                    'A team lead will review your offer before it appears on Open shifts. ' }
                { !requiresOfferApproval &&
                    'Your shift will immediately appear on Open shifts for a teammate to claim. ' }
                You’re still on the hook until someone claims it, and team leads may re-book that
                time if required.
            </Typography>
        </Stack>
    );

    if (tone === 'accent') {
        return (
            <>
                <AccentOfferButton
                    endIcon={ <ChevronRightIcon fontSize="small" sx={{ ml: -0.5 }} /> }
                    onClick={() => setOpen(true)}
                    size="small">
                    Offer
                </AccentOfferButton>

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
                    {dialogBody}
                </ResponsiveConfirmationDialog>
            </>
        );
    }

    return (
        <ConfirmActionButton
            action={handleOffer}
            confirmColor="primary"
            confirmLabel="Offer shift"
            icon={ <SwapHorizIcon fontSize="small" /> }
            label="Offer"
            startIcon={ <SwapHorizIcon fontSize="small" /> }
            title="Offer this shift?">
            {dialogBody}
        </ConfirmActionButton>
    );
}

const AccentOfferButton = styled(Button)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        backgroundColor: palette.m3.tileAccentD.iconBackground,
        color: palette.m3.tileAccentD.text,
        flexShrink: 0,
        fontWeight: 600,
        minWidth: 0,
        padding: theme.spacing(0.375, 1.375),
        '&:hover': {
            backgroundColor: palette.m3.tileAccentD.iconBackground,
            opacity: 0.9,
        },
    };
});
