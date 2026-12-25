// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useOptimistic, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import Box from '@mui/material/Box';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';

import { IconBadge } from '../components/IconBadge';
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { updateDryRunParticipation } from './SettingsActions';

/**
 * Props accepted by the `<DryRunParticipationForm>` component.
 */
interface DryRunParticipationFormProps {
    eventSlug: string;
    initialParticipating: boolean;
}

/**
 * Toggle row allowing a developer to opt their account in or out of dry-run notification
 * delivery while global dry-run mode is active.
 */
export function DryRunParticipationForm(props: DryRunParticipationFormProps) {
    const router = useRouter();
    const { showToast } = useScheduleToast();
    const [ participating, setOptimisticParticipating ] = useOptimistic(props.initialParticipating);
    const [ pending, startTransition ] = useTransition();

    function handleChange(_event: unknown, checked: boolean) {
        startTransition(async () => {
            setOptimisticParticipating(checked);

            let response;
            try {
                response = await updateDryRunParticipation(
                    props.eventSlug, { participating: checked });
            } catch {
                showToast({
                    durationMs: 4000,
                    key: 'settings-dry-run',
                    message: 'Unable to update dry-run participation.',
                    tone: 'error',
                });
                return;
            }

            if (response.success) {
                showToast({
                    durationMs: 2500,
                    key: 'settings-dry-run',
                    message: checked
                        ? 'Opted in to dry-run notifications'
                        : 'Opted out of dry-run notifications',
                    tone: 'success',
                });
                router.refresh();
            } else {
                showToast({
                    durationMs: 4000,
                    key: 'settings-dry-run',
                    message: response.error ?? 'Unable to update dry-run participation.',
                    tone: 'error',
                });
            }
        });
    }

    return (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 1.5, py: 1.25 }}>
            <IconBadge size="sm" tone="warning">
                <NotificationsOutlinedIcon fontSize="small" />
            </IconBadge>
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Typography variant="subtitle2">
                    Participate in dry run
                </Typography>
                <Typography color="textSecondary" variant="body2">
                    Receive notifications during dry-run mode.
                </Typography>
            </Box>
            <Switch
                checked={participating}
                disabled={pending}
                onChange={handleChange}
                slotProps={{ input: { 'aria-label': 'Participate in dry run' } }} />
        </Stack>
    );
}
