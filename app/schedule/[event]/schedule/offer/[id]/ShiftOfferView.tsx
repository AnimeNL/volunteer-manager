// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ShiftOfferPageData, ShiftOfferTeammate } from '../../../volunteers/VolunteerDirectory';
import { ActionPillButton } from '../../../components/ActionPillButton';
import { Avatar } from '@components/Avatar';
import { EmptyStateCard } from '../../../components/EmptyStateCard';
import { ExpandChevron } from '../../../components/ScheduleRowPrimitives';
import { IconBadge } from '../../../components/IconBadge';
import { ScheduleList } from '../../../components/ScheduleList';
import { SearchField } from '../../../components/SearchField';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { VolunteerShiftOfferButton } from '../../../volunteers/VolunteerShiftOfferButton';
import { VolunteerShiftSwapButton } from '../../../volunteers/VolunteerShiftSwapButton';
import { cardHoverSurface, mixColor } from '../../../lib/scheduleStyles';
import { pluralize } from '../../../lib/format';

import { kCollapseTimeoutMs, kIconBadgeSmBorderRadiusPx, kSegmentedRowBorderRadiusPx }
    from '../../../Constants';

/**
 * Threshold of matching teammates at or below which all rows expand automatically.
 */
const kAutoExpandThreshold = 4;

/**
 * Props accepted by `<ShiftOfferView>`.
 */
interface ShiftOfferViewProps {
    data: ShiftOfferPageData;
    eventSlug: string;
}

/**
 * Filters `teammates` by the active day selection and search query (matching teammate name, role,
 * or any available shift's title, day label, or time).
 */
function filterTeammates(
    teammates: readonly ShiftOfferTeammate[],
    selectedDay: string,
    trimmedQuery: string): ShiftOfferTeammate[]
{
    const lowerQuery = trimmedQuery.toLowerCase();
    const filtered: ShiftOfferTeammate[] = [];

    for (const teammate of teammates) {
        let shifts = selectedDay === 'all'
            ? teammate.shifts
            : teammate.shifts.filter(shift => shift.dayKey === selectedDay);

        if (lowerQuery && shifts.length > 0) {
            const personMatches =
                teammate.name.toLowerCase().includes(lowerQuery) ||
                teammate.role.toLowerCase().includes(lowerQuery);
            if (!personMatches) {
                shifts = shifts.filter(shift =>
                    shift.title.toLowerCase().includes(lowerQuery) ||
                    shift.dayLabel.toLowerCase().includes(lowerQuery) ||
                    shift.time.toLowerCase().includes(lowerQuery));
            }
        }

        if (shifts.length > 0)
            filtered.push({ ...teammate, shifts });
    }

    return filtered;
}

/**
 * Groups `shifts` by logical festival day, preserving their existing chronological order.
 */
function groupShiftsByDay(shifts: ShiftOfferTeammate['shifts']) {
    const groups: { dayKey: string; dayLabel: string; shifts: ShiftOfferTeammate['shifts'] }[] =
        [];

    for (const shift of shifts) {
        const last = groups.at(-1);
        if (last?.dayKey === shift.dayKey)
            last.shifts.push(shift);
        else
            groups.push({ dayKey: shift.dayKey, dayLabel: shift.dayLabel, shifts: [ shift ] });
    }

    return groups;
}

/**
 * Client view for `/schedule/[event]/schedule/offer/[id]`, combining the Colour 5 "Offer to anyone"
 * card (or cut-off notice) above the searchable, day-filterable teammate swap roster.
 */
export function ShiftOfferView(props: ShiftOfferViewProps) {
    const { data, eventSlug } = props;

    const [ selectedDay, setSelectedDay ] = useState<string>('all');
    const [ query, setQuery ] = useState<string>('');
    const [ expandedIds, setExpandedIds ] = useState<ReadonlySet<number>>(() => new Set());
    const [ collapsedIds, setCollapsedIds ] = useState<ReadonlySet<number>>(() => new Set());

    const trimmedQuery = query.trim();
    const filteredTeammates = data.canSwap
        ? filterTeammates(data.teammates, selectedDay, trimmedQuery)
        : [];
    const autoExpand = filteredTeammates.length <= kAutoExpandThreshold;

    const isExpanded = (teammateId: number) =>
        autoExpand ? !collapsedIds.has(teammateId) : expandedIds.has(teammateId);

    const toggleExpanded = (teammateId: number) => {
        const setter = autoExpand ? setCollapsedIds : setExpandedIds;
        setter(prev => {
            const next = new Set(prev);
            if (next.has(teammateId))
                next.delete(teammateId);
            else
                next.add(teammateId);
            return next;
        });
    };

    const dayOptions = [
        { label: 'All', value: 'all' },
        ...data.days.map(day => ({ label: day.label, value: day.dateKey })),
    ];

    return (
        <Stack spacing={2} useFlexGap>
            { data.canOfferToAnyone &&
                <ScheduleList variant="segmented">
                    <OfferAnyoneCard spacing={1}>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{ alignItems: 'center', minWidth: 0 }}>
                            <OfferAnyoneBadge>
                                <GroupsOutlinedIcon fontSize="small" />
                            </OfferAnyoneBadge>
                            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                <Typography color="inherit" noWrap variant="subtitle2">
                                    Offer to anyone
                                </Typography>
                            </Box>
                            <VolunteerShiftOfferButton
                                assignmentId={data.assignmentId}
                                eventSlug={eventSlug}
                                fullTime={data.fullTime}
                                requiresOfferApproval={data.requiresOfferApproval}
                                teamName={data.teamName}
                                title={data.title}
                                tone="accent" />
                        </Stack>
                        <Typography
                            color="inherit"
                            sx={{ display: 'block', lineHeight: 1.5, opacity: 0.88 }}
                            variant="caption">
                            Offers this shift to others without a trade. You’re still on the hook
                            until someone claims it, and team leads may re-book that time if
                            required.
                        </Typography>
                    </OfferAnyoneCard>
                    { !!data.requiresOfferApproval &&
                        <ApprovalSubCard direction="row" spacing={1.25}>
                            <ScheduleOutlinedIcon fontSize="small" sx={{ flexShrink: 0 }} />
                            <Typography color="inherit" variant="caption">
                                <strong>Needs lead approval</strong> before appearing on Open
                                shifts.
                            </Typography>
                        </ApprovalSubCard> }
                </ScheduleList> }

            { data.closedWithinCutoff &&
                <ClosedOfferCard direction="row" spacing={1.5}>
                    <IconBadge size="sm" tone="warning">
                        <ScheduleOutlinedIcon fontSize="small" />
                    </IconBadge>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Typography variant="subtitle2">
                            Open offers closed
                        </Typography>
                        <Typography color="textSecondary" variant="caption">
                            Closed within {data.cutoffMinutes} min of start · Swap directly below
                            or contact a lead.
                        </Typography>
                    </Box>
                </ClosedOfferCard> }

            { data.canSwap &&
                <Stack spacing={1.5} useFlexGap>
                    <Typography color="textSecondary" sx={{ px: 0.25 }} variant="overline">
                        { data.canOfferToAnyone ? 'Or swap with a teammate' : 'Swap with a teammate' }
                    </Typography>

                    { data.teammates.length > 0 &&
                        <>
                            <Stack spacing={1} useFlexGap>
                                <SearchField
                                    ariaLabel="Filter teammates by name or shift"
                                    onChange={setQuery}
                                    placeholder="Filter by name or shift…"
                                    value={query}
                                    variant="card" />
                                { data.days.length > 1 &&
                                    <SegmentedControl
                                        aria-label="Filter by day"
                                        onChange={setSelectedDay}
                                        options={dayOptions}
                                        value={selectedDay} /> }
                            </Stack>

                            { filteredTeammates.length > 0 &&
                                <ScheduleList variant="segmented">
                                    { filteredTeammates.map(teammate => {
                                        const expanded = isExpanded(teammate.id);
                                        const countLabel =
                                            pluralize(teammate.shifts.length, 'available shift');
                                        const subtitle = teammate.roleLeader
                                            ? `${teammate.role} · ${countLabel}`
                                            : countLabel;

                                        return (
                                            <TeammateCard key={teammate.id}>
                                                <TeammateHeaderButton
                                                    aria-expanded={expanded}
                                                    onClick={() => toggleExpanded(teammate.id)}>
                                                    <Stack
                                                        direction="row"
                                                        spacing={1.5}
                                                        sx={{
                                                            alignItems: 'center',
                                                            minWidth: 0,
                                                            width: '100%',
                                                        }}>
                                                        <Avatar src={teammate.avatar}>
                                                            {teammate.name}
                                                        </Avatar>
                                                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                                            <Typography noWrap variant="subtitle2">
                                                                {teammate.name}
                                                            </Typography>
                                                            <Typography
                                                                color="textSecondary"
                                                                noWrap
                                                                variant="body2">
                                                                {subtitle}
                                                            </Typography>
                                                        </Box>
                                                        <ExpandChevron
                                                            expanded={expanded}
                                                            fontSize="small" />
                                                    </Stack>
                                                </TeammateHeaderButton>

                                                <Collapse
                                                    in={expanded}
                                                    timeout={kCollapseTimeoutMs}
                                                    unmountOnExit>
                                                    <SunkenShiftsWrapper>
                                                        <SunkenShiftsCard spacing={1.25}>
                                                            { groupShiftsByDay(teammate.shifts).map(
                                                                group => (
                                                                    <Box key={group.dayKey}>
                                                                        <Typography
                                                                            color="textSecondary"
                                                                            sx={{
                                                                                display: 'block',
                                                                                mb: 0.25,
                                                                            }}
                                                                            variant="overline">
                                                                            {group.dayLabel}
                                                                        </Typography>
                                                                        <DayShiftList>
                                                                            { group.shifts.map(
                                                                                shift => (
                                                                                    <ShiftRow
                                                                                        key={shift.assignmentId}>
                                                                                        <Typography
                                                                                            noWrap
                                                                                            sx={{
                                                                                                flex: '1 1 auto',
                                                                                                minWidth: 0,
                                                                                            }}
                                                                                            variant="body2">
                                                                                            {shift.title}
                                                                                        </Typography>
                                                                                        <Typography
                                                                                            color="textSecondary"
                                                                                            sx={{
                                                                                                flexShrink: 0,
                                                                                                whiteSpace: 'nowrap',
                                                                                            }}
                                                                                            variant="caption">
                                                                                            {shift.time}
                                                                                        </Typography>
                                                                                        <VolunteerShiftSwapButton
                                                                                            eventSlug={eventSlug}
                                                                                            requesterAssignmentId={data.assignmentId}
                                                                                            requesterFullTime={data.fullTime}
                                                                                            requesterTitle={data.title}
                                                                                            targetAssignmentId={shift.assignmentId}
                                                                                            targetFirstName={teammate.firstName}
                                                                                            targetFullTime={shift.fullTime}
                                                                                            targetName={teammate.name}
                                                                                            targetTitle={shift.title} />
                                                                                    </ShiftRow>
                                                                                )) }
                                                                        </DayShiftList>
                                                                    </Box>
                                                                )) }
                                                        </SunkenShiftsCard>
                                                    </SunkenShiftsWrapper>
                                                </Collapse>
                                            </TeammateCard>
                                        );
                                    }) }
                                </ScheduleList> }

                            { filteredTeammates.length === 0 &&
                                <EmptyStateCard
                                    action={
                                        <ActionPillButton
                                            onClick={() => {
                                                setQuery('');
                                                setSelectedDay('all');
                                            }}
                                            size="small"
                                            tone="secondary">
                                            Clear filter
                                        </ActionPillButton>
                                    }
                                    description={
                                        trimmedQuery
                                            ? `No available shifts match “${trimmedQuery}”.`
                                            : 'No available shifts on the selected day.'
                                    }
                                    icon={ <SwapHorizIcon fontSize="large" /> }
                                    title="No matching teammates" /> }
                        </> }

                    { data.teammates.length === 0 &&
                        <EmptyStateCard
                            description={data.canOfferToAnyone
                                ? 'No teammates have a non-overlapping shift available to swap ' +
                                    'with right now. You can offer your shift to anyone above ' +
                                    'instead.'
                                : 'No teammates have a non-overlapping shift available to swap ' +
                                    'with right now.'}
                            icon={ <SwapHorizIcon fontSize="large" /> }
                            title="No available swaps" /> }

                    { data.omittedTeammatesCount > 0 &&
                        <Alert severity="warning">
                            { data.omittedTeammatesCount === 1
                                ? '1 teammate isn’t shown because they have no shifts available ' +
                                    'to swap without an overlap.'
                                : `${data.omittedTeammatesCount} teammates aren’t shown because ` +
                                    'they have no shifts available to swap without an overlap.' }
                        </Alert> }
                </Stack> }
        </Stack>
    );
}

const OfferAnyoneCard = styled(Stack)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.m3.tileAccentD.background,
        borderRadius: kSegmentedRowBorderRadiusPx,
        color: palette.m3.tileAccentD.text,
        padding: theme.spacing(1.75),
    };
});

const OfferAnyoneBadge = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.tileAccentD.iconBackground,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.m3.tileAccentD.icon,
        display: 'inline-flex',
        flexShrink: 0,
        height: 32,
        justifyContent: 'center',
        width: 32,
    };
});

const ApprovalSubCard = styled(Stack)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.warning.main, 22, palette.m3.sheet),
        borderRadius: kSegmentedRowBorderRadiusPx,
        color: palette.warning.main,
        padding: theme.spacing(1, 1.75),
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.warning.main, 24, palette.m3.sheet),
        }),
    };
});

const ClosedOfferCard = styled(Stack)(({ theme }) => ({
    alignItems: 'center',
    backgroundColor: (theme.vars || theme).palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(1.5),
}));

const TeammateCard = styled(Box)(({ theme }) => ({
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

const SunkenShiftsWrapper = styled('div')(({ theme }) => ({
    padding: theme.spacing(0, 1.5, 1.5),
}));

const SunkenShiftsCard = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(1.25, 1.5),
}));

const DayShiftList = styled('div')(({ theme }) => ({
    '& > :not(:first-child)': {
        borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    },
}));

const ShiftRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1.5),
    minWidth: 0,
    padding: theme.spacing(0.75, 0),
}));
