// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { FormGrid } from '@components/FormGrid';

import { updateScheduleTimeOffset } from './SettingsActions';

/**
 * Props accepted by the <TimeOffsetForm> component.
 */
interface TimeOffsetFormProps {
    eventSlug: string;
    hasOverride: boolean;
    initialDateTime: string;
    timeZone: string;
}

/**
 * Developer-only form allowing the signed-in user to simulate a different date and time in the
 * schedule portal without affecting other volunteers.
 */
export function TimeOffsetForm(props: TimeOffsetFormProps) {
    const router = useRouter();
    const [ resetError, setResetError ] = useState<string>();
    const [ resetting, startReset ] = useTransition();

    const action = useMemo(
        () => updateScheduleTimeOffset.bind(null, props.eventSlug),
        [ props.eventSlug ]);

    const defaultValues = useMemo(
        () => ({ dateTime: props.initialDateTime }),
        [ props.initialDateTime ]);

    function handleReset() {
        setResetError(undefined);
        startReset(async () => {
            let response;
            try {
                response = await action({ dateTime: null });
            } catch {
                setResetError('Unable to reset the simulated time.');
                return;
            }

            if (response.success)
                router.refresh();
            else
                setResetError(response.error ?? 'Unable to reset the simulated time.');
        });
    }

    return (
        <Stack spacing={2}>
            <Stack spacing={0.5}>
                <Typography variant="subtitle1">
                    Simulated date and time
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    Offset the schedule clock for your account ({props.timeZone}) to test the
                    portal as if the event were active.
                </Typography>
            </Stack>
            <FormGrid action={action} callToAction="Apply" defaultValues={defaultValues}>
                <Grid size={{ xs: 12 }}>
                    <TextFieldElement
                        fullWidth
                        label={`Date and time (${props.timeZone})`}
                        name="dateTime"
                        required
                        size="small"
                        slotProps={{ inputLabel: { shrink: true } }}
                        type="datetime-local" />
                </Grid>
            </FormGrid>
            { !!resetError &&
                <Alert severity="error" onClose={() => setResetError(undefined)}>
                    {resetError}
                </Alert> }
            { !!props.hasOverride &&
                <Box>
                    <Button
                        loading={resetting}
                        onClick={handleReset}
                        size="small"
                        variant="outlined">
                        Reset
                    </Button>
                </Box> }
        </Stack>
    );
}
