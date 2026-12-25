// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { SwapCompatibleTeammate, SwapRosterData } from './VolunteerDirectory';
import { ActionPillButton } from '../components/ActionPillButton';
import { Avatar } from '@components/Avatar';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { FilterChip } from '../components/ScheduleChips';
import { ScheduleList } from '../components/ScheduleList';
import { VolunteerShiftOfferButton } from './VolunteerShiftOfferButton';
import { VolunteerShiftSwapButton } from './VolunteerShiftSwapButton';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import { cardHoverSurface, mixColor } from '../lib/scheduleStyles';

import { kCollapseTimeoutMs, kSegmentedRowBorderRadiusPx } from '../Constants';

/**
 * Threshold of compatible teammates at or below which all rows expand automatically.
 */
const kAutoExpandThreshold = 4;

/**
 * Props accepted by `<VolunteerSwapRoster>`.
 */
interface VolunteerSwapRosterProps {
    eventSlug: string;
    roster: SwapRosterData;
}

/**
 * Swap-focused team roster showing only teammates with compatible shifts, optional day filter
 * chips, inline shift expansion, and a 1-tap swap dialog directly on the roster.
 */
export function VolunteerSwapRoster(props: VolunteerSwapRosterProps) {
    const { eventSlug, roster } = props;
    const { days, offerInfo, swapAssignmentId, teammates, viewerId } = roster;

    const [ selectedDay, setSelectedDay ] = useState<string>('all');
    const [ expandedIds, setExpandedIds ] = useState<ReadonlySet<number>>(() => new Set());
    const [ collapsedIds, setCollapsedIds ] = useState<ReadonlySet<number>>(() => new Set());

    const filteredTeammates: SwapCompatibleTeammate[] = selectedDay === 'all'
        ? teammates
        : teammates
            .map(teammate => ({
                ...teammate,
                shifts: teammate.shifts.filter(shift => shift.dayKey === selectedDay),
            }))
            .filter(teammate => teammate.shifts.length > 0);

    const autoExpand = filteredTeammates.length <= kAutoExpandThreshold;

    const isExpanded = (teammateId: number) =>
        autoExpand ? !collapsedIds.has(teammateId) : expandedIds.has(teammateId);

    const toggleExpanded = (teammateId: number) => {
        if (autoExpand) {
            setCollapsedIds(prev => {
                const next = new Set(prev);
                if (next.has(teammateId))
                    next.delete(teammateId);
                else
                    next.add(teammateId);
                return next;
            });
        } else {
            setExpandedIds(prev => {
                const next = new Set(prev);
                if (next.has(teammateId))
                    next.delete(teammateId);
                else
                    next.add(teammateId);
                return next;
            });
        }
    };

    if (!teammates.length) {
        return (
            <EmptyStateCard
                action={offerInfo.canOffer ? (
                    <VolunteerShiftOfferButton
                        assignmentId={swapAssignmentId}
                        eventSlug={eventSlug}
                        fullTime={offerInfo.fullTime}
                        requiresOfferApproval={offerInfo.requiresOfferApproval}
                        title={offerInfo.title} />
                ) : (
                    <ActionPillButton
                        LinkComponent={Link}
                        href={getSchedulePath(eventSlug, `/volunteers/${viewerId}`)}
                        size="small"
                        tone="primary">
                        Offer shift instead
                    </ActionPillButton>
                )}
                description={
                    'No teammates have a non-overlapping shift available to swap with right now. ' +
                    'You can offer your shift for cover instead.'
                }
                icon={ <SwapHorizIcon fontSize="large" /> }
                title="No compatible swaps" />
        );
    }

    return (
        <Stack spacing={2} useFlexGap>
            { days.length > 1 &&
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap' }} useFlexGap>
                    <FilterChip
                        active={selectedDay === 'all'}
                        label="All"
                        onClick={() => setSelectedDay('all')} />
                    { days.map(day => (
                        <FilterChip
                            key={day.dateKey}
                            active={selectedDay === day.dateKey}
                            label={day.label}
                            onClick={() => setSelectedDay(day.dateKey)} />
                    )) }
                </Stack> }

            <ScheduleList variant="segmented">
                { filteredTeammates.map(teammate => {
                    const expanded = isExpanded(teammate.id);
                    const subtitle = teammate.roleLeader
                        ? `${teammate.role} · ${pluralize(teammate.shifts.length, 'compatible shift')}`
                        : pluralize(teammate.shifts.length, 'compatible shift');

                    return (
                        <TeammateCard key={teammate.id} expanded={expanded}>
                            <TeammateHeaderButton
                                aria-expanded={expanded}
                                onClick={() => toggleExpanded(teammate.id)}>
                                <Stack
                                    direction="row"
                                    spacing={1.5}
                                    sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
                                    <Avatar src={teammate.avatar}>{teammate.name}</Avatar>
                                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                        <Typography noWrap variant="subtitle2">
                                            {teammate.name}
                                        </Typography>
                                        <Typography color="textSecondary" noWrap variant="body2">
                                            {subtitle}
                                        </Typography>
                                    </Box>
                                    <ExpandChevron expanded={expanded} fontSize="small" />
                                </Stack>
                            </TeammateHeaderButton>

                            <Collapse
                                in={expanded}
                                timeout={kCollapseTimeoutMs}
                                unmountOnExit>
                                <ShiftsContainer spacing={1}>
                                    { teammate.shifts.map(shift => (
                                        <ShiftRow key={shift.assignmentId}>
                                            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                                <Typography noWrap variant="subtitle2">
                                                    {shift.title}
                                                </Typography>
                                                <Typography
                                                    color="textSecondary"
                                                    noWrap
                                                    variant="caption">
                                                    {`${shift.dayLabel} · ${shift.time}`}
                                                </Typography>
                                            </Box>
                                            <VolunteerShiftSwapButton
                                                assignmentId={shift.assignmentId}
                                                eventSlug={eventSlug}
                                                fullTime={shift.fullTime}
                                                preferredSwapAssignmentId={swapAssignmentId}
                                                swapState={shift.swapState}
                                                targetFirstName={teammate.firstName}
                                                targetName={teammate.name}
                                                title={shift.title} />
                                        </ShiftRow>
                                    )) }
                                </ShiftsContainer>
                            </Collapse>
                        </TeammateCard>
                    );
                }) }
            </ScheduleList>
        </Stack>
    );
}

const TeammateCard = styled(Box, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.background.paper,
    borderRadius: kSegmentedRowBorderRadiusPx,
    overflow: 'hidden',
}));

const TeammateHeaderButton = styled(ButtonBase)(({ theme }) => ({
    display: 'flex',
    padding: theme.spacing(1.25, 1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',
    '&:hover': {
        backgroundColor: cardHoverSurface(theme),
    },
}));

const ShiftsContainer = styled(Stack)(({ theme }) => ({
    borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    padding: theme.spacing(1, 1.5, 1.25),
}));

const ShiftRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: theme.shape.borderRadius,
    display: 'flex',
    gap: theme.spacing(1.5),
    justifyContent: 'space-between',
    padding: theme.spacing(1, 1.25),
}));
