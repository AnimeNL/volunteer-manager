// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ConfirmActionButton } from '../../../components/ConfirmActionButton';

import { respondShiftSwap } from '../../../volunteers/VolunteerShiftSwapActions';

/**
 * Client action bar allowing the swap recipient to accept or decline a pending shift swap.
 */
export function ShiftSwapResponseActions(props: {
    eventSlug: string;
    requesterName: string;
    token: string;
}) {
    const { eventSlug, requesterName, token } = props;

    const router = useRouter();
    const [ error, setError ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    function handleAccept() {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await respondShiftSwap({
                    accept: true,
                    event: eventSlug,
                    token,
                });
                if (response.success)
                    router.refresh();
                else
                    setError(response.error ?? 'Unable to process this shift swap.');
            } catch {
                setError('Unable to process this shift swap.');
            }
        });
    }

    return (
        <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5}>
                <Button
                    disabled={loading}
                    fullWidth
                    loading={loading}
                    onClick={handleAccept}
                    variant="contained">
                    Accept swap
                </Button>
                <ConfirmActionButton
                    action={() => respondShiftSwap({ accept: false, event: eventSlug, token })}
                    color="secondary"
                    confirmColor="error"
                    confirmLabel="Decline swap"
                    disabled={loading}
                    icon={ <CancelOutlinedIcon fontSize="small" /> }
                    iconTone="error"
                    label="Decline"
                    size="medium"
                    title="Decline swap invite?"
                    variant="contained">
                    <Typography color="textSecondary" variant="body2">
                        <strong>{requesterName}</strong> will be notified that you declined, and
                        neither schedule will change.
                    </Typography>
                </ConfirmActionButton>
            </Stack>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}
