// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import Chip from '@mui/material/Chip';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import Stack from '@mui/material/Stack';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import Typography from '@mui/material/Typography';

import type { BackupOfferEmptyReason, BackupOffersData } from './OpenShiftSelector';
import { ConfirmActionButton } from '../../components/ConfirmActionButton';
import { FilterChip } from '../../components/ScheduleChips';
import { IconBadge } from '../../components/IconBadge';
import { ShiftActionRow, ShiftDayGroupCard } from '../ShiftDayGroupCard';
import { mixColor } from '../../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../../Constants';

import { offerBackupShift } from './BackupOfferActions';

/**
 * Props accepted by `<BackupOfferSection>`.
 */
interface BackupOfferSectionProps {
    /**
     * Precomputed backup offer suggestions and daily cap state per eligible team.
     */
    data: BackupOffersData;

    /**
     * Active event slug passed to the `offerBackupShift` Server Action.
     */
    eventSlug: string;

    /**
     * Whether to render the section heading and intro copy above the backup slot list.
     */
    showHeading?: boolean;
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
 * Inline day-grouped backup volunteering section letting volunteers claim 1-hour backup slots
 * directly from `/schedule/[event]/schedule/open`.
 */
export function BackupOfferSection(props: BackupOfferSectionProps) {
    const { data, eventSlug, showHeading = true } = props;

    const [ selectedTeamId, setSelectedTeamId ] = useState<number>(data.teams[0].teamId);

    const activeTeam = data.teams.find(team => team.teamId === selectedTeamId) ?? data.teams[0];
    const hasSlots = activeTeam.dayGroups.length > 0;
    const emptyCopy = getEmptyStateCopy(activeTeam.emptyReason, data.dailyLimit);

    return (
        <Stack spacing={1.5} useFlexGap>
            { showHeading &&
                <Stack spacing={0.25} sx={{ px: 0.5 }}>
                    <Typography color="textSecondary" component="h2" variant="overline">
                        Backup volunteering
                    </Typography>
                    { hasSlots &&
                        <Typography color="textSecondary" variant="body2">
                            Pick a 1-hour slot where extra backup cover would help most.
                        </Typography> }
                </Stack> }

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
                            label={team.teamName}
                            onClick={() => setSelectedTeamId(team.teamId)} />
                    )) }
                </Stack> }

            { hasSlots && activeTeam.cappedDays.length > 0 &&
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                        alignItems: 'center',
                        bgcolor: mixColor(
                            'var(--mui-palette-info-main)',
                            16,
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

            { hasSlots &&
                <Stack spacing={1.25} useFlexGap>
                    { activeTeam.dayGroups.map(group => (
                        <ShiftDayGroupCard
                            dayLabel={group.dayLabel}
                            key={group.dayKey}
                            surface="paper">
                            { group.slots.map(slot => (
                                <ShiftActionRow
                                    action={
                                        <ConfirmActionButton
                                            action={() => offerBackupShift({
                                                event: eventSlug,
                                                startMs: slot.startMs,
                                                teamId: activeTeam.teamId,
                                            })}
                                            confirmColor="primary"
                                            confirmLabel="Claim backup slot"
                                            icon={ <EventAvailableOutlinedIcon fontSize="small" /> }
                                            label="Claim"
                                            successToast={{
                                                key: `backup-offer-${slot.startMs}`,
                                                message: 'Backup slot added to your schedule',
                                            }}
                                            title="Claim this backup slot?">
                                            <Typography color="textSecondary" variant="body2">
                                                You’re claiming a 1-hour backup slot for{' '}
                                                <strong>{activeTeam.teamName}</strong> on{' '}
                                                <strong>{group.dayLabel} ({slot.timeLabel})</strong>
                                                . It’ll land on your schedule straight away.
                                                Thank you for stepping up!
                                            </Typography>
                                        </ConfirmActionButton>
                                    }
                                    badge={
                                        slot.noCover &&
                                        <Chip
                                            color="warning"
                                            label="No cover"
                                            size="small"
                                            variant="tonal" />
                                    }
                                    key={slot.startMs}
                                    meta={slot.timeLabel}
                                    primary={slot.periodLabel} />
                            )) }
                        </ShiftDayGroupCard>
                    )) }
                </Stack> }

            { !hasSlots &&
                <Stack
                    spacing={1}
                    sx={{
                        alignItems: 'center',
                        bgcolor: 'background.paper',
                        borderRadius: 1,
                        p: 2.5,
                        textAlign: 'center',
                    }}>
                    { activeTeam.emptyReason === 'limit-reached' &&
                        <IconBadge size="sm" tone="info">
                            <StarBorderOutlinedIcon fontSize="small" />
                        </IconBadge> }
                    { activeTeam.emptyReason === 'all-clash' &&
                        <IconBadge size="sm" tone="warning">
                            <EventBusyOutlinedIcon fontSize="small" />
                        </IconBadge> }
                    { activeTeam.emptyReason === 'well-covered' &&
                        <IconBadge size="sm" tone="secondary">
                            <CheckCircleOutlinedIcon fontSize="small" />
                        </IconBadge> }
                    <Typography variant="subtitle2">{emptyCopy.title}</Typography>
                    <Typography color="textSecondary" variant="body2">
                        {emptyCopy.description}
                    </Typography>
                </Stack> }
        </Stack>
    );
}
