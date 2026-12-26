// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import Typography from '@mui/material/Typography';

import { ConfirmActionButton } from '../../components/ConfirmActionButton';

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

    return (
        <ConfirmActionButton
            action={() => claimOpenShift({ event: eventSlug, scheduleId })}
            confirmColor="primary"
            confirmLabel="Claim shift"
            icon={ <EventAvailableOutlinedIcon fontSize="small" /> }
            label="Claim"
            successToast={{
                key: `claim-shift-${scheduleId}`,
                message: 'Shift added to your schedule',
            }}
            title="Claim this shift?"
            variant="contained">
            <Typography color="textSecondary" variant="body2">
                You’re picking up <strong>{title}</strong> for {teamName} ({fullTime}). It’ll land
                on your schedule straight away. Thank you for stepping in!
            </Typography>
        </ConfirmActionButton>
    );
}
