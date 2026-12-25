// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import AddIcon from '@mui/icons-material/Add';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import Grid from '@mui/material/Grid';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Stack from '@mui/material/Stack';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { BackupOfferEmptyReason, BackupOffersData } from './OpenShiftSelector';
import { FilterChip } from '../../components/ScheduleChips';
import { HeaderActionButton } from '../../components/ActionPillButton';
import { ResponsiveDialog } from '@components/ResponsiveDialog';
import { mixColor } from '../../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../../Constants';

import { offerBackupShift } from './BackupOfferActions';

/**
 * Props accepted by `<OfferBackupButton>`.
 */
interface OfferBackupButtonProps {
    compactOnMobile?: boolean;
    data: BackupOffersData;
    eventSlug: string;
}

function getEmptyStateCopy(reason: BackupOfferEmptyReason | undefined, dailyLimit: number): {
    description: string;
    title: string;
} {
    if (reason === 'limit-reached') {
        return {
            title: 'You’re all set for backup',
            description:
                `You’ve reached the limit of ${dailyLimit} extra backup shifts per day. ` +
                'Thank you for stepping up!',
        };
    }

    if (reason === 'all-clash') {
        return {
            title: 'Your schedule is packed',
            description:
                'All remaining windows needing backup overlap with your existing shifts.',
        };
    }

    return {
        title: 'Backup cover is looking great',
        description:
            'Every window that fits your schedule already has enough backup volunteers. ' +
            'Thanks for checking!',
    };
}

function formatCappedDaysNote(cappedDays: readonly string[], dailyLimit: number): string {
    const dayList = cappedDays.join(', ');
    return `Daily limit (${dailyLimit}) reached on ${dayList}; showing other days.`;
}

/**
 * Header CTA button and responsive M3 dialog letting volunteers pick a 1-hour backup window.
 */
export function OfferBackupButton(props: OfferBackupButtonProps) {
    const { compactOnMobile = false, data, eventSlug } = props;

    const router = useRouter();
    const [ open, setOpen ] = useState(false);
    const [ selectedTeamId, setSelectedTeamId ] = useState<number>(data.teams[0].teamId);
    const [ selectedStartMs, setSelectedStartMs ] = useState<number | undefined>(
        data.teams[0].defaultStartMs);
    const [ error, setError ] = useState<string | undefined>();
    const [ submitting, startSubmit ] = useTransition();

    const activeTeam = data.teams.find(team => team.teamId === selectedTeamId) ?? data.teams[0];

    const handleOpen = () => {
        setError(undefined);
        setSelectedStartMs(activeTeam.defaultStartMs);
        setOpen(true);
    };

    const handleSelectTeam = (teamId: number) => {
        setError(undefined);
        setSelectedTeamId(teamId);
        const nextTeam = data.teams.find(team => team.teamId === teamId);
        setSelectedStartMs(nextTeam?.defaultStartMs);
    };

    function handleSubmit() {
        if (selectedStartMs === undefined)
            return;

        setError(undefined);
        startSubmit(async () => {
            try {
                const response = await offerBackupShift({
                    event: eventSlug,
                    startMs: selectedStartMs,
                    teamId: activeTeam.teamId,
                });

                if (response.success) {
                    setOpen(false);
                    if (response.redirect)
                        router.push(response.redirect);
                    else
                        router.refresh();
                } else {
                    setError(response.error ?? 'Unable to offer backup availability.');
                }
            } catch {
                setError('Unable to offer backup availability.');
            }
        });
    }

    const handleClose = () => {
        if (!submitting)
            setOpen(false);
    };

    const hasSlots = activeTeam.dayGroups.length > 0;
    const closeLabel = hasSlots ? 'Cancel' : 'Close';
    const emptyCopy = getEmptyStateCopy(activeTeam.emptyReason, data.dailyLimit);

    return (
        <>
            { compactOnMobile &&
                <HeaderActionButton
                    icon={ <AddIcon fontSize="small" /> }
                    label="Offer backup"
                    onClick={handleOpen} /> }
            { !compactOnMobile &&
                <Button
                    color="primary"
                    onClick={handleOpen}
                    size="small"
                    startIcon={ <AddIcon fontSize="small" /> }
                    sx={{ whiteSpace: 'nowrap' }}
                    variant="contained">
                    Offer backup
                </Button> }

            <ResponsiveDialog
                additionalButtons={
                    hasSlots &&
                    <Button
                        disabled={selectedStartMs === undefined}
                        loading={submitting}
                        onClick={handleSubmit}
                        size="small"
                        variant="contained">
                        Offer backup
                    </Button>
                }
                closeLabel={closeLabel}
                onClose={handleClose}
                open={open}
                title="Offer backup">
                <Stack spacing={2} useFlexGap>
                    { data.teams.length > 1 &&
                        <Stack
                            aria-label="Team"
                            direction="row"
                            role="group"
                            spacing={0.75}
                            sx={{ flexWrap: 'wrap' }}
                            useFlexGap>
                            { data.teams.map(team => (
                                <FilterChip
                                    key={team.teamId}
                                    active={team.teamId === activeTeam.teamId}
                                    colour={team.teamColour}
                                    colourDark={team.teamColourDark}
                                    disabled={submitting}
                                    label={team.teamName}
                                    onClick={() => handleSelectTeam(team.teamId)} />
                            )) }
                        </Stack> }

                    { hasSlots &&
                        <>
                            <Typography color="textSecondary" variant="body2">
                                Pick a 1-hour slot where extra backup cover would help most.
                            </Typography>

                            { activeTeam.cappedDays.length > 0 &&
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{
                                        alignItems: 'center',
                                        bgcolor: mixColor(
                                            'var(--mui-palette-info-main)',
                                            12,
                                            'var(--mui-palette-m3-sheet)'),
                                        borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                        color: 'info.main',
                                        px: 1.5,
                                        py: 1,
                                    }}>
                                    <InfoOutlinedIcon fontSize="small" sx={{ flexShrink: 0 }} />
                                    <Typography color="inherit" variant="caption">
                                        {formatCappedDaysNote(activeTeam.cappedDays, data.dailyLimit)}
                                    </Typography>
                                </Stack> }

                            <Stack spacing={1.5} useFlexGap>
                                { activeTeam.dayGroups.map(group => (
                                    <Stack key={group.dayKey} spacing={0.75} useFlexGap>
                                        <Typography
                                            color="textSecondary"
                                            sx={{ fontWeight: 600 }}
                                            variant="caption">
                                            {group.dayLabel}
                                        </Typography>
                                        <Grid container spacing={1}>
                                            { group.slots.map(slot => {
                                                const selected = slot.startMs === selectedStartMs;
                                                return (
                                                    <Grid key={slot.startMs} size={{ xs: 6 }}>
                                                        <SlotTile
                                                            disabled={submitting}
                                                            onClick={
                                                                () => setSelectedStartMs(slot.startMs)
                                                            }
                                                            selected={selected}>
                                                            <Stack
                                                                direction="row"
                                                                spacing={0.5}
                                                                sx={{
                                                                    alignItems: 'center',
                                                                    justifyContent: 'space-between',
                                                                    minHeight: 20,
                                                                    width: '100%',
                                                                }}>
                                                                <Typography
                                                                    color={selected
                                                                        ? 'inherit'
                                                                        : 'textSecondary'}
                                                                    sx={{ fontWeight: 600 }}
                                                                    variant="caption">
                                                                    {slot.periodLabel}
                                                                </Typography>
                                                                { slot.noCover &&
                                                                    <Chip
                                                                        color="warning"
                                                                        label="No cover"
                                                                        variant="tonal" /> }
                                                            </Stack>
                                                            <Typography
                                                                sx={{
                                                                    fontVariantNumeric:
                                                                        'tabular-nums',
                                                                }}
                                                                variant="subtitle2">
                                                                {slot.timeLabel}
                                                            </Typography>
                                                        </SlotTile>
                                                    </Grid>
                                                );
                                            }) }
                                        </Grid>
                                    </Stack>
                                )) }
                            </Stack>
                        </> }

                    { !hasSlots &&
                        <Stack
                            spacing={1}
                            sx={{
                                alignItems: 'center',
                                bgcolor: 'm3.sheet',
                                borderRadius: `${kIconBadgeSmBorderRadiusPx}px`,
                                p: 2.5,
                                textAlign: 'center',
                            }}>
                            { activeTeam.emptyReason === 'limit-reached' &&
                                <StarBorderOutlinedIcon color="primary" /> }
                            { activeTeam.emptyReason === 'all-clash' &&
                                <EventBusyOutlinedIcon color="warning" /> }
                            { activeTeam.emptyReason === 'well-covered' &&
                                <CheckCircleOutlinedIcon color="success" /> }
                            <Typography variant="subtitle2">{emptyCopy.title}</Typography>
                            <Typography color="textSecondary" variant="body2">
                                {emptyCopy.description}
                            </Typography>
                        </Stack> }

                    <Collapse in={!!error} unmountOnExit>
                        <Alert severity="error" onClose={() => setError(undefined)}>
                            {error}
                        </Alert>
                    </Collapse>
                </Stack>
            </ResponsiveDialog>
        </>
    );
}

const SlotTile = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'flex-start',
        backgroundColor: palette.m3.sheet,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.text.primary,
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing(0.375),
        outline: 'none',
        outlineOffset: -1,
        padding: theme.spacing(1.25),
        textAlign: 'left',
        width: '100%',
        '&:disabled': {
            opacity: 0.6,
        },
        '&:hover': {
            backgroundColor: mixColor(palette.text.primary, 6, palette.m3.sheet),
        },
        variants: [
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                    outline: `2px solid ${palette.primary.main}`,
                    '&:hover': {
                        backgroundColor: palette.secondary.main,
                    },
                },
            },
        ],
    };
});
