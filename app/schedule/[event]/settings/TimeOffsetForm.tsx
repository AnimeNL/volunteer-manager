// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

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
import { useScheduleToast } from '../components/ScheduleToastProvider';

import { updateScheduleTimeOffset } from './SettingsActions';

/**
 * Active clock precedence source for the simulated clock.
 */
type ClockSource = 'dry-run' | 'none' | 'user';

/**
 * Quick-jump timestamp preset rendered inside the simulated clock dialog.
 */
export interface SimulatedClockPreset {
    /**
     * Target wall-clock date and time in the event’s time zone (`YYYY-MM-DD[T]HH:mm`).
     */
    dateTime: string;

    /**
     * Concise pill label shown in the preset strip.
     */
    label: string;
}

/**
 * Props accepted by the `<TimeOffsetForm>` component.
 */
interface TimeOffsetFormProps {
    /**
     * Human-readable relative offset summary (e.g. `+6d 12h`), when a custom offset is active.
     */
    deltaLabel?: string;

    /**
     * Event slug passed to `updateScheduleTimeOffset`.
     */
    eventSlug: string;

    /**
     * Formatted effective portal timestamp (e.g. `Thu 23 Apr, 06:35`).
     */
    formattedCurrentTime: string;

    /**
     * Formatted global dry-run timestamp when global dry-run mode is enabled.
     */
    formattedGlobalDryRunTime?: string;

    /**
     * Effective portal timestamp in `YYYY-MM-DD[T]HH:mm` format for nudges and the picker default.
     */
    initialDateTime: string;

    /**
     * Event-derived quick-jump presets shown inside the clock dialog.
     */
    presets: readonly SimulatedClockPreset[];

    /**
     * Active clock precedence source (`'none'`, `'dry-run'`, or `'user'`).
     */
    timeOffsetSource: ClockSource;

    /**
     * IANA time zone identifier for the event (e.g. `Europe/Amsterdam`).
     */
    timeZone: string;
}

/**
 * Warning banner shown whenever a global dry-run offset, a personal custom clock override, or
 * both are active.
 */
function ClockWarningBanner(props: {
    deltaLabel?: string;
    formattedCurrentTime: string;
    formattedGlobalDryRunTime?: string;
    timeOffsetSource: ClockSource;
}) {
    const {
        deltaLabel,
        formattedCurrentTime,
        formattedGlobalDryRunTime,
        timeOffsetSource,
    } = props;

    if (timeOffsetSource === 'none')
        return null;

    const isCustom = timeOffsetSource === 'user';
    const hasGlobalDryRun = !!formattedGlobalDryRunTime;

    let title: string;
    let body: React.ReactNode;

    if (isCustom && hasGlobalDryRun) {
        title = 'Custom clock active';
        body = (
            <>
                Set to <strong>{formattedCurrentTime}</strong> (overrides global dry run at{' '}
                <strong>{formattedGlobalDryRunTime}</strong>).
            </>
        );
    } else if (isCustom) {
        title = 'Custom clock active';
        body = (
            <>
                Portal time is <strong>{formattedCurrentTime}</strong>
                { !!deltaLabel && ` (${deltaLabel})` }.
            </>
        );
    } else {
        title = 'Global dry run active';
        body = (
            <>
                Shared time is <strong>{formattedGlobalDryRunTime ?? formattedCurrentTime}</strong>.
                Notifications go to participating accounts only.
            </>
        );
    }

    return (
        <Alert severity="warning">
            <AlertTitle>{title}</AlertTitle>
            {body}
        </Alert>
    );
}

/**
 * Modal dialog (bottom sheet on mobile) for picking a preset milestone or exact simulated clock.
 */
function SimulatedClockDialog(props: {
    draftDateTime: string;
    hasGlobalDryRun: boolean;
    hasOverride: boolean;
    onApply: () => void;
    onChangeDateTime: (value: string) => void;
    onClose: () => void;
    onReset: () => void;
    onSelectPreset: (preset: SimulatedClockPreset) => void;
    open: boolean;
    pending: boolean;
    presets: readonly SimulatedClockPreset[];
    timeZone: string;
}) {
    const {
        draftDateTime,
        hasGlobalDryRun,
        hasOverride,
        onApply,
        onChangeDateTime,
        onClose,
        onReset,
        onSelectPreset,
        open,
        pending,
        presets,
        timeZone,
    } = props;

    return (
        <ResponsiveDialog
            additionalButtons={
                <>
                    <Button
                        disabled={!draftDateTime}
                        loading={pending}
                        onClick={onApply}
                        size="small"
                        variant="contained">
                        Apply
                    </Button>
                    { hasOverride &&
                        <Button
                            color="error"
                            disabled={pending}
                            onClick={onReset}
                            size="small"
                            variant="text">
                            { hasGlobalDryRun ? 'Use dry-run time' : 'Reset to live' }
                        </Button> }
                </>
            }
            closeLabel="Cancel"
            description={`Jump to an event milestone or pick an exact time (${timeZone}).`}
            maxWidth="xs"
            onClose={onClose}
            open={open}
            title="Set simulated clock">
            { presets.length > 0 &&
                <Stack spacing={1}>
                    <Typography color="textSecondary" variant="overline">
                        Presets
                    </Typography>
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                        { presets.map(preset =>
                            <ActionPillButton
                                key={preset.label}
                                disabled={pending}
                                onClick={() => onSelectPreset(preset)}
                                tone="surface">
                                {preset.label}
                            </ActionPillButton> ) }
                    </Stack>
                </Stack> }
            <TextField
                fullWidth
                label={`Date and time (${timeZone})`}
                onChange={event => onChangeDateTime(event.target.value)}
                size="small"
                slotProps={{ inputLabel: { shrink: true } }}
                type="datetime-local"
                value={draftDateTime} />
        </ResponsiveDialog>
    );
}

/**
 * Developer-only control row and dialog allowing the signed-in user to simulate a different date
 * and time in the schedule portal without affecting other volunteers.
 */
export function TimeOffsetForm(props: TimeOffsetFormProps) {
    const {
        deltaLabel,
        eventSlug,
        formattedCurrentTime,
        formattedGlobalDryRunTime,
        initialDateTime,
        presets,
        timeOffsetSource,
        timeZone,
    } = props;

    const router = useRouter();
    const { showToast } = useScheduleToast();
    const [ dialogOpen, setDialogOpen ] = useState(false);
    const [ draftDateTime, setDraftDateTime ] = useState(initialDateTime);
    const [ pending, startTransition ] = useTransition();

    function applyDateTime(dateTime: string | null, successMessage: string) {
        startTransition(async () => {
            let response;
            try {
                response = await updateScheduleTimeOffset(eventSlug, { dateTime });
            } catch {
                showToast({
                    durationMs: 4000,
                    key: 'settings-clock',
                    message: 'Unable to update the simulated clock.',
                    tone: 'error',
                });
                return;
            }

            if (response.success) {
                setDialogOpen(false);
                showToast({
                    durationMs: 2500,
                    key: 'settings-clock',
                    message: successMessage,
                    tone: 'success',
                });
                router.refresh();
            } else {
                showToast({
                    durationMs: 4000,
                    key: 'settings-clock',
                    message: response.error ?? 'Unable to update the simulated clock.',
                    tone: 'error',
                });
            }
        });
    }

    function handleNudge(hours: number) {
        const shifted = Temporal.PlainDateTime.from(initialDateTime)
            .toZonedDateTime(timeZone)
            .add({ hours });

        applyDateTime(
            formatDate(shifted, 'YYYY-MM-DD[T]HH:mm'),
            `Clock shifted to ${formatDate(shifted, 'ddd HH:mm')}`);
    }

    function handleReset() {
        const message = formattedGlobalDryRunTime
            ? 'Personal override cleared (using global dry run)'
            : 'Simulated clock reset to live time';

        applyDateTime(/* dateTime= */ null, message);
    }

    function handleOpenDialog() {
        setDraftDateTime(initialDateTime);
        setDialogOpen(true);
    }

    function handleSelectPreset(preset: SimulatedClockPreset) {
        const target = Temporal.PlainDateTime.from(preset.dateTime).toZonedDateTime(timeZone);
        applyDateTime(
            preset.dateTime,
            `Jumped to ${preset.label} (${formatDate(target, 'ddd HH:mm')})`);
    }

    function handleApplyDraft() {
        if (!draftDateTime)
            return;

        const target = Temporal.PlainDateTime.from(draftDateTime).toZonedDateTime(timeZone);
        applyDateTime(
            draftDateTime,
            `Simulated time set to ${formatDate(target, 'ddd D MMM, HH:mm')}`);
    }

    return (
        <>
            <ClockWarningBanner
                deltaLabel={deltaLabel}
                formattedCurrentTime={formattedCurrentTime}
                formattedGlobalDryRunTime={formattedGlobalDryRunTime}
                timeOffsetSource={timeOffsetSource} />

            <ScheduleSection title="Simulated clock">
                <Stack
                    direction="row"
                    spacing={1.5}
                    useFlexGap
                    sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.5, py: 1.25 }}>
                    <ButtonBase
                        disabled={pending}
                        onClick={handleOpenDialog}
                        sx={{
                            alignItems: 'center',
                            borderRadius: 1,
                            display: 'flex',
                            flex: '1 1 200px',
                            gap: 1.5,
                            minWidth: 0,
                            textAlign: 'left',
                        }}>
                        <IconBadge
                            size="sm"
                            tone={timeOffsetSource === 'dry-run' ? 'warning' : 'secondary'}>
                            <ScheduleOutlinedIcon fontSize="small" />
                        </IconBadge>
                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                            <Typography variant="subtitle2">
                                Simulated clock
                            </Typography>
                            <Typography color="textSecondary" variant="body2">
                                Offset the portal clock for your account.
                            </Typography>
                        </Box>
                    </ButtonBase>

                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <ActionPillButton
                            aria-label="Shift back 1 hour"
                            disabled={pending}
                            onClick={() => handleNudge(-1)}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                            tone="surface">
                            −1h
                        </ActionPillButton>
                        <ActionPillButton
                            aria-label="Shift forward 1 hour"
                            disabled={pending}
                            onClick={() => handleNudge(1)}
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                            tone="surface">
                            +1h
                        </ActionPillButton>
                        <ActionPillButton
                            disabled={pending}
                            onClick={handleOpenDialog}
                            tone="secondary">
                            Change
                        </ActionPillButton>
                    </Stack>
                </Stack>
            </ScheduleSection>

            <SimulatedClockDialog
                draftDateTime={draftDateTime}
                hasGlobalDryRun={!!formattedGlobalDryRunTime}
                hasOverride={timeOffsetSource === 'user'}
                onApply={handleApplyDraft}
                onChangeDateTime={setDraftDateTime}
                onClose={() => setDialogOpen(false)}
                onReset={handleReset}
                onSelectPreset={handleSelectPreset}
                open={dialogOpen}
                pending={pending}
                presets={presets}
                timeZone={timeZone} />
        </>
    );
}
