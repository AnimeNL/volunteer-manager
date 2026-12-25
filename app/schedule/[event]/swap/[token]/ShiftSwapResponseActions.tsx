// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';

import { respondShiftSwap } from '../../volunteers/VolunteerShiftSwapActions';

/**
 * Client action bar allowing the swap recipient to accept or decline a pending shift swap.
 */
export function ShiftSwapResponseActions(props: {
    eventSlug: string;
    token: string;
}) {
    const { eventSlug, token } = props;

    const router = useRouter();
    const [ error, setError ] = useState<string | undefined>();
    const [ loading, startTransition ] = useTransition();

    function handleRespond(accept: boolean) {
        setError(undefined);
        startTransition(async () => {
            try {
                const response = await respondShiftSwap({ accept, event: eventSlug, token });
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
                    onClick={() => handleRespond(/* accept= */ true)}
                    variant="contained">
                    Accept swap
                </Button>
                <Button
                    color="secondary"
                    disabled={loading}
                    onClick={() => handleRespond(/* accept= */ false)}
                    variant="contained">
                    Decline
                </Button>
            </Stack>
            <Collapse in={!!error} unmountOnExit>
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert>
            </Collapse>
        </Stack>
    );
}
