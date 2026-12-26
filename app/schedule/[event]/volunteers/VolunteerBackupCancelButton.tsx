// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Alert from '@mui/material/Alert';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ConfirmActionButton } from '../components/ConfirmActionButton';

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

    return (
        <ConfirmActionButton
            action={() => cancelBackupShift({ event: eventSlug, scheduleId: assignmentId })}
            confirmColor="error"
            confirmLabel="Cancel backup"
            disabled={pastCutoff}
            icon={ <CancelOutlinedIcon fontSize="small" /> }
            iconTone="error"
            label="Cancel"
            startIcon={ <CancelOutlinedIcon fontSize="small" /> }
            successToast={{
                key: `backup-cancel-${assignmentId}`,
                message: 'Backup shift cancelled',
            }}
            title="Cancel backup shift?">
            <Stack spacing={1.5} useFlexGap>
                <Typography color="textSecondary" variant="body2">
                    You’re removing yourself from <strong>{title}</strong>
                    {fullTime ? ` (${fullTime})` : ''}. This slot will open back up for other
                    volunteers.
                </Typography>
                { !!isSoleBackupCover &&
                    <Alert severity="warning">
                        You’re currently the only backup volunteer for this slot. Cancelling leaves
                        this hour without backup cover until someone else steps in.
                    </Alert> }
            </Stack>
        </ConfirmActionButton>
    );
}
