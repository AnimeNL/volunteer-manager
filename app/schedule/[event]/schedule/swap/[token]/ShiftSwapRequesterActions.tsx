// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Typography from '@mui/material/Typography';

import { ConfirmActionButton } from '../../../components/ConfirmActionButton';
import { ShareLinkActions } from '../../../volunteers/ShareLinkActions';
import { toAbsoluteScheduleUrl } from '../../../volunteers/shareShiftLink';

import { cancelShiftSwap } from '../../../volunteers/VolunteerShiftSwapActions';

/**
 * Props accepted by `<ShiftSwapRequesterActions>`.
 */
interface ShiftSwapRequesterActionsProps {
    eventSlug: string;
    swapId: number;
    swapUrl: string;
    targetName: string;
    title: string;
}

/**
 * Action bar rendered when the swap requester opens their own pending swap link, allowing them
 * to share, copy, or cancel the invite after confirmation.
 */
export function ShiftSwapRequesterActions(props: ShiftSwapRequesterActionsProps) {
    const { eventSlug, swapId, swapUrl, targetName, title } = props;
    const absoluteSwapUrl = toAbsoluteScheduleUrl(swapUrl);

    return (
        <ShareLinkActions
            copyText={absoluteSwapUrl}
            extraAction={
                <ConfirmActionButton
                    action={() => cancelShiftSwap({ event: eventSlug, swapId })}
                    color="warning"
                    confirmColor="error"
                    confirmLabel="Cancel invite"
                    icon={ <CancelOutlinedIcon fontSize="small" /> }
                    iconTone="error"
                    label="Cancel invite"
                    size="medium"
                    successToast={{
                        key: `shift-swap-${swapId}`,
                        message: 'Swap invite cancelled',
                    }}
                    title="Cancel swap invite?"
                    variant="text">
                    <Typography color="textSecondary" variant="body2">
                        Your swap link with <strong>{targetName}</strong> will stop working and
                        neither schedule will change.
                    </Typography>
                </ConfirmActionButton>
            }
            sharePayload={{
                title: `Shift swap with ${targetName}`,
                text: `Swap invite for ${title}`,
                url: absoluteSwapUrl,
            }} />
    );
}
