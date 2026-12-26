// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { ActionPillButton } from '../components/ActionPillButton';
import { IconBadge } from '../components/IconBadge';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { ScheduleSection } from '../components/ScheduleSection';
import { formatDate } from '@lib/Temporal';
import { useScheduleAction } from '../lib/useScheduleAction';

import { updateScheduleTimeOffset } from './SettingsActions';

type ClockSource = 'dry-run' | 'none' | 'user';

/** Quick-jump timestamp preset rendered inside the simulated clock dialog. */
export interface SimulatedClockPreset {
    dateTime: string;
    label: string;
}

interface TimeOffsetFormProps {
    deltaLabel?: string;
    eventSlug: string;
    formattedCurrentTime: string;
    formattedGlobalDryRunTime?: string;
    initialDateTime: string;
    presets: readonly SimulatedClockPreset[];
    timeOffsetSource: ClockSource;
    timeZone: string;
}

function ClockWarningBanner(props: {
    deltaLabel?: string;
    formattedCurrentTime: string;
    formattedGlobalDryRunTime?: string;
    timeOffsetSource: ClockSource;
}) {
    const { deltaLabel, formattedCurrentTime, formattedGlobalDryRunTime,
        timeOffsetSource } = props;
    if (timeOffsetSource === 'none')
        return null;

    const isCustom = timeOffsetSource === 'user';
    const hasGlobalDryRun = !!formattedGlobalDryRunTime;

    return (
        <Alert severity="warning">
            <AlertTitle>{ isCustom ? 'Custom clock active' : 'Global dry run active' }</AlertTitle>
            { isCustom && hasGlobalDryRun &&
                <>
                    Set to <strong>{formattedCurrentTime}</strong> (overrides global dry run at{' '}
                    <strong>{formattedGlobalDryRunTime}</strong>).
                </> }
            { isCustom && !hasGlobalDryRun &&
                <>
                    Portal time is <strong>{formattedCurrentTime}</strong>
                    { !!deltaLabel && ` (${deltaLabel})` }.
                </> }
            { !isCustom &&
                <>
                    Shared time is{' '}
                    <strong>{formattedGlobalDryRunTime ?? formattedCurrentTime}</strong>.
                    Notifications go to participating accounts only.
                </> }
        </Alert>
    );
}

/**
 * Developer-only control row and dialog allowing the signed-in user to simulate a different date
 * and time in the schedule portal without affecting other volunteers.
 */
export function TimeOffsetForm(props: TimeOffsetFormProps) {
    const { deltaLabel, eventSlug, formattedCurrentTime, formattedGlobalDryRunTime,
        initialDateTime, presets, timeOffsetSource, timeZone } = props;

    const [ dialogOpen, setDialogOpen ] = useState(false);
    const [ draftDateTime, setDraftDateTime ] = useState(initialDateTime);
    const { pending, run } = useScheduleAction();

    function applyDateTime(dateTime: string | null, successMessage: string) {
        run(() => updateScheduleTimeOffset(eventSlug, { dateTime }), {
            errorMessage: 'Unable to update the simulated clock.',
            onSuccess: () => setDialogOpen(false),
            refresh: true,
            successMessage,
            toastKey: 'settings-clock',
        });
    }

    function handleNudge(hours: number) {
        const shifted = Temporal.PlainDateTime.from(initialDateTime)
            .toZonedDateTime(timeZone)
            .add({ hours });
        applyDateTime(
            formatDate(shifted, 'YYYY-MM-DD[T]HH:mm'),
            `Clock shifted to ${formatDate(shifted, 'dddd HH:mm')}`);
    }

    function handleReset() {
        applyDateTime(/* dateTime= */ null, formattedGlobalDryRunTime
            ? 'Personal override cleared (using global dry run)'
            : 'Simulated clock reset to live time');
    }

    function handleOpenDialog() {
        setDraftDateTime(initialDateTime);
        setDialogOpen(true);
    }

    function handleSelectPreset(preset: SimulatedClockPreset) {
        const target = Temporal.PlainDateTime.from(preset.dateTime).toZonedDateTime(timeZone);
        applyDateTime(
            preset.dateTime,
            `Jumped to ${preset.label} (${formatDate(target, 'dddd HH:mm')})`);
    }

    function handleApplyDraft() {
        if (!draftDateTime)
            return;

        const target = Temporal.PlainDateTime.from(draftDateTime).toZonedDateTime(timeZone);
        applyDateTime(
            draftDateTime,
            `Simulated time set to ${formatDate(target, 'dddd D MMM, HH:mm')}`);
    }

    return (
        <>
            <ClockWarningBanner
                deltaLabel={deltaLabel}
                formattedCurrentTime={formattedCurrentTime}
                formattedGlobalDryRunTime={formattedGlobalDryRunTime}
                timeOffsetSource={timeOffsetSource} />

            <ScheduleSection title="Simulated clock">
                <Stack direction="row" spacing={1.5} useFlexGap
                       sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.5, py: 1.25 }}>
                    <ButtonBase disabled={pending} onClick={handleOpenDialog} sx={{
                        alignItems: 'center',
                        borderRadius: 1,
                        display: 'flex',
                        flex: '1 1 200px',
                        gap: 1.5,
                        minWidth: 0,
                        textAlign: 'left',
                    }}>
                        <IconBadge size="sm"
                                   tone={timeOffsetSource === 'dry-run' ? 'warning' : 'secondary'}>
                            <ScheduleOutlinedIcon fontSize="small" />
                        </IconBadge>
                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                            <Typography variant="subtitle2">Simulated clock</Typography>
                            <Typography color="textSecondary" variant="body2">
                                Offset the portal clock for your account.
                            </Typography>
                        </Box>
                    </ButtonBase>

                    <Stack direction="row" spacing={0.75}
                           sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <ActionPillButton aria-label="Shift back 1 hour" disabled={pending}
                                          onClick={() => handleNudge(-1)}
                                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                                          tone="surface">
                            −1h
                        </ActionPillButton>
                        <ActionPillButton aria-label="Shift forward 1 hour" disabled={pending}
                                          onClick={() => handleNudge(1)}
                                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                                          tone="surface">
                            +1h
                        </ActionPillButton>
                        <ActionPillButton disabled={pending} onClick={handleOpenDialog}
                                          tone="secondary">
                            Change
                        </ActionPillButton>
                    </Stack>
                </Stack>
            </ScheduleSection>

            <ResponsiveDialog
                additionalButtons={
                    <>
                        <Button disabled={!draftDateTime} loading={pending}
                                onClick={handleApplyDraft} size="small" variant="contained">
                            Apply
                        </Button>
                        { timeOffsetSource === 'user' &&
                            <Button color="error" disabled={pending} onClick={handleReset}
                                    size="small" variant="text">
                                { formattedGlobalDryRunTime
                                    ? 'Use dry-run time'
                                    : 'Reset to live' }
                            </Button> }
                    </>
                }
                closeLabel="Cancel"
                description={`Jump to an event milestone or pick an exact time (${timeZone}).`}
                maxWidth="xs" onClose={() => setDialogOpen(false)} open={dialogOpen}
                title="Set simulated clock">
                { presets.length > 0 &&
                    <Stack spacing={1}>
                        <Typography color="textSecondary" variant="overline">Presets</Typography>
                        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                            { presets.map(preset =>
                                <ActionPillButton key={preset.label} disabled={pending}
                                                  onClick={() => handleSelectPreset(preset)}
                                                  tone="surface">
                                    {preset.label}
                                </ActionPillButton> ) }
                        </Stack>
                    </Stack> }
                <TextField fullWidth label={`Date and time (${timeZone})`}
                           onChange={event => setDraftDateTime(event.target.value)} size="small"
                           slotProps={{ inputLabel: { shrink: true } }} type="datetime-local"
                           value={draftDateTime} />
            </ResponsiveDialog>
        </>
    );
}
