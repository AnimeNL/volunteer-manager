// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Alert from '@mui/material/Alert';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { IconBadge } from '../components/IconBadge';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { ShiftActionPillButton } from './VolunteerShiftOfferButton';

import { cancelBackupShift } from '../schedule/open/BackupOfferActions';

/**
 * Props accepted by `<VolunteerBackupCancelButton>`.
 */
interface VolunteerBackupCancelButtonProps {
    assignmentId: number;
    eventSlug: string;
    fullTime?: string;
    isSoleBackupCover?: boolean;
    pastCutoff: boolean;
    title: string;
}

/**
 * Compact tonal pill button allowing a volunteer to cancel a future backup shift they offered
 * themselves. Disabled once the configured approval cut-off window has been reached.
 */
export function VolunteerBackupCancelButton(props: VolunteerBackupCancelButtonProps) {
    const {
        assignmentId, eventSlug, fullTime, isSoleBackupCover = false, pastCutoff, title,
    } = props;

    const [ open, setOpen ] = useState(false);

    const handleCancel = async () => {
        return cancelBackupShift({
            event: eventSlug,
            scheduleId: assignmentId,
        });
    };

    return (
        <>
            <ShiftActionPillButton
                disabled={pastCutoff}
                onClick={() => setOpen(true)}
                size="small"
                startIcon={ <CancelOutlinedIcon fontSize="small" /> }>
                Cancel
            </ShiftActionPillButton>

            <ResponsiveConfirmationDialog
                action={handleCancel}
                confirmColor="error"
                confirmLabel="Cancel backup"
                icon={
                    <IconBadge size="sm" tone="error">
                        <CancelOutlinedIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setOpen(false)}
                open={open}
                title="Cancel backup shift?">
                <Stack spacing={1.5} useFlexGap>
                    <Typography color="textSecondary" variant="body2">
                        You’re removing yourself from <strong>{title}</strong>
                        {fullTime ? ` (${fullTime})` : ''}. This slot will open back up for other
                        volunteers.
                    </Typography>
                    { !!isSoleBackupCover &&
                        <Alert severity="warning">
                            You’re currently the only backup volunteer for this slot. Cancelling
                            leaves this hour without backup cover until someone else steps in.
                        </Alert> }
                </Stack>
            </ResponsiveConfirmationDialog>
        </>
    );
}
