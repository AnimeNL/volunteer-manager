// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import Alert from '@mui/material/Alert';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { updateDryRunParticipation } from './SettingsActions';

/**
 * Props accepted by the `<DryRunParticipationForm>` component.
 */
interface DryRunParticipationFormProps {
    eventSlug: string;
    initialParticipating: boolean;
}

/**
 * Checkbox form allowing a developer to opt their account in or out of dry-run notification
 * delivery while global dry-run mode is active.
 */
export function DryRunParticipationForm(props: DryRunParticipationFormProps) {
    const router = useRouter();
    const [ error, setError ] = useState<string>();
    const [ participating, setParticipating ] = useState<boolean>(props.initialParticipating);
    const [ pending, startTransition ] = useTransition();

    function handleChange(_event: unknown, checked: boolean) {
        setError(undefined);
        setParticipating(checked);

        startTransition(async () => {
            let response;
            try {
                response = await updateDryRunParticipation(
                    props.eventSlug, { participating: checked });
            } catch {
                setParticipating(!checked);
                setError('Unable to update dry-run participation.');
                return;
            }

            if (response.success) {
                router.refresh();
            } else {
                setParticipating(!checked);
                setError(response.error ?? 'Unable to update dry-run participation.');
            }
        });
    }

    return (
        <Stack spacing={1.5}>
            <Stack spacing={0.5}>
                <Typography variant="subtitle1">
                    Dry run participation
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    Opt your account in to receive schedule notifications and reminders while
                    global dry-run mode is active.
                </Typography>
            </Stack>
            <FormControlLabel
                control={
                    <Checkbox
                        checked={participating}
                        disabled={pending}
                        onChange={handleChange}
                        size="small" />
                }
                label="Participate in dry run" />
            { !!error &&
                <Alert severity="error" onClose={() => setError(undefined)}>
                    {error}
                </Alert> }
        </Stack>
    );
}
