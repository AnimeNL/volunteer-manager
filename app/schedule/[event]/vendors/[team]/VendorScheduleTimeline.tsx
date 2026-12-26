// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { VendorScheduleTimeline, VendorScheduleTimelineDay, VendorTimelineRow,
    VendorTimelineShift, VendorTimelineTick } from '../vendorScheduleTimeline';
import { Badge } from '../../components/Badge';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { SegmentedControl } from '../../components/SegmentedControl';
import { TeamDot } from '../../components/TeamDot';
import { formatVolunteerNames } from '../../lib/format';
import { mixColor } from '../../lib/scheduleStyles';

import { kPillBorderRadius } from '../../Constants';

const kDesktopGridColumns = '168px minmax(0, 1fr) 128px';

interface VendorScheduleTimelineProps {
    timeline: VendorScheduleTimeline;
}

/**
 * Material Design 3 swimlane timeline for First Aid and Security vendor schedules, showing one
 * full-name row per scheduled team member against a shared trimmed logical-day axis.
 */
export function VendorScheduleTimeline(props: VendorScheduleTimelineProps) {
    const { days, initialDayId } = props.timeline;
    const [ selectedDayId, setSelectedDayId ] = useState(initialDayId);
    const [ selectedVendorId, setSelectedVendorId ] = useState<number | undefined>();

    const activeDayIndex = Math.max(0, days.findIndex(day => day.id === selectedDayId));
    const activeDay = days[activeDayIndex];
    const selectedRow = selectedVendorId !== undefined
        ? activeDay.rows.find(row => row.vendorId === selectedVendorId)
        : undefined;

    const handleSelectDay = (dayId: string) => {
        setSelectedDayId(dayId);
        setSelectedVendorId(undefined);
    };

    const dayOptions = days.map(day => ({
        label: day.isToday ? `${day.shortLabel} · Today` : day.shortLabel,
        value: day.id,
    }));

    return (
        <Stack spacing={1.5} useFlexGap>
            { days.length > 1 && days.length <= 4 &&
                <SegmentedControl
                    aria-label="Festival day"
                    onChange={handleSelectDay}
                    options={dayOptions}
                    value={activeDay.id} /> }

            { days.length > 4 &&
                <Card sx={{ px: 0.75, py: 0.5 }}>
                    <Stack direction="row" sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}>
                        <IconButton aria-label="Previous day" disabled={activeDayIndex <= 0}
                                    onClick={() => handleSelectDay(days[activeDayIndex - 1].id)}
                                    size="small">
                            <ChevronLeftIcon />
                        </IconButton>
                        <Typography component="div" variant="subtitle2">
                            {activeDay.fullLabel}
                        </Typography>
                        <IconButton aria-label="Next day"
                                    disabled={activeDayIndex >= days.length - 1}
                                    onClick={() => handleSelectDay(days[activeDayIndex + 1].id)}
                                    size="small">
                            <ChevronRightIcon />
                        </IconButton>
                    </Stack>
                </Card> }

            { !activeDay.rows.length &&
                <EmptyStateCard
                    description="No shifts are scheduled for this day."
                    icon={ <EventBusyOutlinedIcon fontSize="large" /> } /> }

            { activeDay.rows.length > 0 &&
                <>
                    <Card sx={{ px: 1.5, py: 1 }}>
                        <Stack direction="row" spacing={1.5} sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}>
                            { activeDay.isToday && activeDay.activeCount > 0 &&
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                    <Badge animation="pulse" count={activeDay.activeCount} liveDot
                                           severity="success" surface="card" />
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                        on site
                                    </Typography>
                                </Stack> }
                            { activeDay.isToday && activeDay.activeCount === 0 &&
                                <Typography color="textSecondary" variant="caption"
                                            sx={{ fontWeight: 600 }}>
                                    Nobody currently on site
                                </Typography> }
                            { !activeDay.isToday &&
                                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                    {`${activeDay.rows.length} staff scheduled`}
                                </Typography> }
                            { !!activeDay.coverageLabel &&
                                <Typography color="textSecondary" variant="caption">
                                    {`Cover ${activeDay.coverageLabel}`}
                                </Typography> }
                        </Stack>
                    </Card>

                    { !!selectedRow &&
                        <SelectionBanner sx={{ px: 1.5, py: 0.875 }}>
                            <Stack direction="row" spacing={1} sx={{
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}>
                                <Typography sx={{ minWidth: 0 }} variant="caption">
                                    <strong>{selectedRow.name}</strong>
                                    { selectedRow.overlapFirstNames.length > 0 &&
                                        ` · Works alongside ${formatVolunteerNames(
                                            selectedRow.overlapFirstNames)}` }
                                    { selectedRow.overlapFirstNames.length === 0 &&
                                        ' · Working solo' }
                                </Typography>
                                <Button color="inherit"
                                        onClick={() => setSelectedVendorId(undefined)}
                                        size="small" sx={{ flexShrink: 0, minWidth: 'auto' }}>
                                    Done
                                </Button>
                            </Stack>
                        </SelectionBanner> }

                    <Card sx={{ overflow: 'hidden' }}>
                        <AxisHeader ticks={activeDay.ticks} />
                        { activeDay.rows.map(row => {
                            const isSelected = selectedRow?.vendorId === row.vendorId;
                            return (
                                <TimelineRow
                                    key={row.vendorId}
                                    dimmed={!!selectedRow && !isSelected}
                                    nowMarker={activeDay.nowMarker}
                                    onSelect={() => setSelectedVendorId(
                                        isSelected ? undefined : row.vendorId)}
                                    row={row}
                                    selected={isSelected}
                                    ticks={activeDay.ticks} />
                            );
                        }) }
                        { (!!activeDay.nowMarker || activeDay.rows.length > 1) &&
                            <Stack direction="row" spacing={1.5} sx={{
                                alignItems: 'center',
                                borderTop: 1,
                                borderColor: 'divider',
                                justifyContent: 'space-between',
                                px: 1.5,
                                py: 0.875,
                            }}>
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                    { !!activeDay.nowMarker &&
                                        <>
                                            <TeamDot colour="error.main" />
                                            <Typography color="textSecondary" variant="caption">
                                                {`Now (${activeDay.nowMarker.label})`}
                                            </Typography>
                                        </> }
                                </Stack>
                                { activeDay.rows.length > 1 &&
                                    <Typography color="textSecondary" variant="caption">
                                        Tap a row to highlight overlaps
                                    </Typography> }
                            </Stack> }
                    </Card>
                </> }
        </Stack>
    );
}

function AxisHeader(props: { ticks: readonly VendorTimelineTick[] }) {
    const { ticks } = props;

    return (
        <Box sx={{
            alignItems: 'center',
            columnGap: 1.5,
            display: { xs: 'block', md: 'grid' },
            gridTemplateColumns: { md: kDesktopGridColumns },
            px: 1.5,
            pt: 1.25,
            pb: 0.75,
        }}>
            <Typography color="textSecondary" variant="caption"
                        sx={{ display: { xs: 'none', md: 'block' }, fontWeight: 500 }}>
                Team member
            </Typography>
            <Box sx={{ height: 18, position: 'relative' }}>
                { ticks.map((tick, index) => {
                    const alignment = index === 0
                        ? 'start'
                        : (index === ticks.length - 1 ? 'end' : 'center');
                    return (
                        <AxisTick
                            key={`${tick.percent}-${tick.label}`}
                            alignment={alignment}
                            style={{ left: `${tick.percent}%` }}
                            variant="caption">
                            {tick.label}
                        </AxisTick>
                    );
                }) }
            </Box>
            <Typography align="right" color="textSecondary" variant="caption"
                        sx={{ display: { xs: 'none', md: 'block' }, fontWeight: 500 }}>
                Hours
            </Typography>
        </Box>
    );
}

function TimelineRow(props: {
    dimmed: boolean;
    nowMarker: VendorScheduleTimelineDay['nowMarker'];
    onSelect: () => void;
    row: VendorTimelineRow;
    selected: boolean;
    ticks: readonly VendorTimelineTick[];
}) {
    const { dimmed, nowMarker, onSelect, row, selected, ticks } = props;

    return (
        <SwimlaneRow aria-pressed={selected} dimmed={dimmed} onClick={onSelect} selected={selected}>
            <Stack direction="row" spacing={1} sx={{
                alignItems: 'center',
                gridArea: 'name',
                minWidth: 0,
            }}>
                <TeamDot colour={row.isActive ? 'success.main' : 'text.disabled'}
                         muted={!row.isActive} />
                <Typography noWrap variant="body2" sx={{ fontWeight: 600 }}>
                    {row.name}
                </Typography>
            </Stack>
            <Typography
                color={row.isActive ? 'primary' : 'textSecondary'}
                noWrap
                sx={{ flexShrink: 0, fontWeight: 500, gridArea: 'hours', textAlign: 'right' }}
                variant="caption">
                {row.hoursLabel}
            </Typography>
            <TrackBar aria-hidden="true" sx={{ gridArea: 'track' }}>
                { ticks.map(tick => tick.percent > 0 && tick.percent < 100 &&
                    <TrackGuide key={`${tick.percent}-${tick.label}`}
                                style={{ left: `${tick.percent}%` }} />) }
                { row.shifts.map(shift => (
                    <ShiftCapsule
                        key={shift.id}
                        shiftState={shift.state}
                        style={{
                            left: `${shift.leftPercent}%`,
                            width: `${shift.widthPercent}%`,
                        }} />
                )) }
                { !!nowMarker && <NowNeedle style={{ left: `${nowMarker.percent}%` }} /> }
            </TrackBar>
        </SwimlaneRow>
    );
}

const AxisTick = styled(Typography, {
    shouldForwardProp: prop => prop !== 'alignment',
})<{ alignment: 'center' | 'end' | 'start' }>(({ theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1.2,
    position: 'absolute',
    top: 0,
    whiteSpace: 'nowrap',
    variants: [
        { props: { alignment: 'start' }, style: { transform: 'translateX(0)' } },
        { props: { alignment: 'center' }, style: { transform: 'translateX(-50%)' } },
        { props: { alignment: 'end' }, style: { transform: 'translateX(-100%)' } },
    ],
}));

const SelectionBanner = styled(Card)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mixColor(palette.secondary.main, 65, palette.background.paper),
        color: palette.secondary.contrastText,
    };
});

const SwimlaneRow = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'dimmed' && prop !== 'selected',
})<{ dimmed: boolean; selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderTop: `1px solid ${mixColor(palette.divider, 65)}`,
        columnGap: theme.spacing(1.5),
        display: 'grid',
        gridTemplateAreas: '"name hours" "track track"',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        padding: theme.spacing(1, 1.5),
        rowGap: theme.spacing(0.75),
        textAlign: 'left',
        transition: theme.transitions.create([ 'background-color', 'opacity' ], {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: palette.action.hover,
        },
        [theme.breakpoints.up('md')]: {
            gridTemplateAreas: '"name track hours"',
            gridTemplateColumns: kDesktopGridColumns,
            padding: theme.spacing(1.125, 1.5),
            rowGap: 0,
        },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
        },
        variants: [
            { props: { dimmed: true }, style: { opacity: 0.45 } },
            {
                props: { selected: true },
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 65, palette.background.paper),
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.secondary.main, 80, palette.background.paper),
                    },
                },
            },
        ],
    };
});

const TrackBar = styled('div')(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    borderRadius: kPillBorderRadius,
    height: 12,
    minWidth: 0,
    position: 'relative',
}));

const TrackGuide = styled('div')(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.divider, 45),
    bottom: 0,
    pointerEvents: 'none',
    position: 'absolute',
    top: 0,
    width: 1,
}));

const ShiftCapsule = styled('div', {
    shouldForwardProp: prop => prop !== 'shiftState',
})<{ shiftState: VendorTimelineShift['state'] }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        borderRadius: kPillBorderRadius,
        bottom: 0,
        position: 'absolute',
        top: 0,
        variants: [
            { props: { shiftState: 'active' }, style: { backgroundColor: palette.primary.main } },
            {
                props: { shiftState: 'default' },
                style: {
                    backgroundColor: mixColor(palette.primary.main, 52, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        backgroundColor:
                            mixColor(palette.primary.main, 46, palette.background.paper),
                    }),
                },
            },
            {
                props: { shiftState: 'past' },
                style: {
                    backgroundColor: mixColor(palette.text.primary, 18, palette.background.paper),
                },
            },
        ],
    };
});

const NowNeedle = styled('div')(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.error.main,
    borderRadius: kPillBorderRadius,
    bottom: -3,
    pointerEvents: 'none',
    position: 'absolute',
    top: -3,
    transform: 'translateX(-50%)',
    width: 2,
    zIndex: 2,
}));
