// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { VendorScheduleTimeline, VendorTimelineRow, VendorTimelineShift, VendorTimelineTick }
    from '../vendorScheduleTimeline';
import { Badge } from '../../components/Badge';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { SegmentedControl } from '../../components/SegmentedControl';
import { TeamDot } from '../../components/TeamDot';
import { mixColor, omitProps } from '../../lib/scheduleStyles';

import { kCardBorderRadiusPx, kPillBorderRadius, kSegmentedRowBorderRadiusPx }
    from '../../Constants';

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

    const activeDayIndex = Math.max(0, days.findIndex(day => day.id === selectedDayId));
    const activeDay = days[activeDayIndex];
    const isLive = activeDay.isToday && activeDay.activeCount > 0;
    const isTodayEmpty = activeDay.isToday && activeDay.activeCount === 0;

    const dayOptions = days.map(day => ({
        label: day.dayLabel,
        shortLabel: day.shortLabel,
        value: day.id,
    }));

    return (
        <Stack spacing={1.5} useFlexGap>
            { days.length > 1 && days.length <= 4 &&
                <SegmentedControl
                    aria-label="Festival day"
                    onChange={setSelectedDayId}
                    options={dayOptions}
                    value={activeDay.id} /> }

            { days.length > 4 &&
                <Card sx={{ px: 0.75, py: 0.5 }}>
                    <Stack direction="row"
                           sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <IconButton aria-label="Previous day" disabled={activeDayIndex <= 0}
                                    onClick={() => setSelectedDayId(days[activeDayIndex - 1].id)}
                                    size="small">
                            <ChevronLeftIcon />
                        </IconButton>
                        <Typography component="div" variant="subtitle2">
                            {activeDay.fullLabel}
                        </Typography>
                        <IconButton aria-label="Next day"
                                    disabled={activeDayIndex >= days.length - 1}
                                    onClick={() => setSelectedDayId(days[activeDayIndex + 1].id)}
                                    size="small">
                            <ChevronRightIcon />
                        </IconButton>
                    </Stack>
                </Card> }

            { !activeDay.rows.length &&
                <EmptyStateCard description="No shifts are scheduled for this day."
                                icon={ <EventBusyOutlinedIcon fontSize="large" /> } /> }

            { activeDay.rows.length > 0 &&
                <Stack spacing={0.375}>
                    <SummaryBand live={isLive}>
                        <Stack direction="row" spacing={1.5}
                               sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                            { isLive &&
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                    <Badge animation="pulse" count={activeDay.activeCount} liveDot
                                           severity="success" surface="card" />
                                    <Typography color="inherit" variant="caption"
                                                sx={{ fontWeight: 600 }}>
                                        on site
                                    </Typography>
                                </Stack> }
                            { isTodayEmpty &&
                                <Typography color="inherit" variant="caption"
                                            sx={{ fontWeight: 600 }}>
                                    Nobody currently on site
                                </Typography> }
                            { !activeDay.isToday &&
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                    <Badge count={activeDay.rows.length} severity="secondary"
                                           surface="card" />
                                    <Typography color="inherit" variant="caption"
                                                sx={{ fontWeight: 600 }}>
                                        staff scheduled
                                    </Typography>
                                </Stack> }
                            { !!activeDay.coverageLabel &&
                                <Typography color="inherit" variant="caption"
                                            sx={{ fontWeight: 500, opacity: 0.86 }}>
                                    {`Cover ${activeDay.coverageLabel}`}
                                </Typography> }
                        </Stack>
                    </SummaryBand>

                    <Card sx={{
                        borderTopLeftRadius: kSegmentedRowBorderRadiusPx,
                        borderTopRightRadius: kSegmentedRowBorderRadiusPx,
                        overflow: 'hidden',
                    }}>
                        <AxisHeader ticks={activeDay.ticks} />
                        { activeDay.rows.map(row =>
                            <TimelineRow
                                key={row.vendorId}
                                nowPercent={activeDay.nowPercent}
                                row={row}
                                ticks={activeDay.ticks} />) }
                    </Card>
                </Stack> }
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
                        <AxisTick key={`${tick.percent}-${tick.label}`} alignment={alignment}
                                  style={{ left: `${tick.percent}%` }} variant="caption">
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
    nowPercent?: number;
    row: VendorTimelineRow;
    ticks: readonly VendorTimelineTick[];
}) {
    const { nowPercent, row, ticks } = props;
    return (
        <SwimlaneRow>
            <Stack direction="row" spacing={1}
                   sx={{ alignItems: 'center', gridArea: 'name', minWidth: 0 }}>
                <TeamDot colour={row.isActive ? 'success.main' : 'text.secondary'}
                         muted={!row.isActive} />
                <Typography noWrap variant="body2" sx={{ fontWeight: 600 }}>
                    {row.name}
                </Typography>
            </Stack>
            <Typography color={row.isActive ? 'primary' : 'textSecondary'} noWrap variant="caption"
                        sx={{
                            flexShrink: 0,
                            fontWeight: 500,
                            gridArea: 'hours',
                            textAlign: 'right',
                        }}>
                {row.hoursLabel}
            </Typography>
            <TrackBar aria-hidden="true" sx={{ gridArea: 'track' }}>
                { ticks.map(tick => tick.percent > 0 && tick.percent < 100 &&
                    <TrackGuide key={`${tick.percent}-${tick.label}`}
                                style={{ left: `${tick.percent}%` }} />) }
                { row.shifts.map(shift =>
                    <ShiftCapsule key={shift.id} shiftState={shift.state} style={{
                        left: `${shift.leftPercent}%`,
                        width: `${shift.widthPercent}%`,
                    }} />) }
                { nowPercent !== undefined && <NowNeedle style={{ left: `${nowPercent}%` }} /> }
            </TrackBar>
        </SwimlaneRow>
    );
}

const AxisTick = styled(Typography, {
    shouldForwardProp: omitProps('alignment'),
})<{ alignment: 'center' | 'end' | 'start' }>(({ theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1.2,
    position: 'absolute',
    top: 0,
    whiteSpace: 'nowrap',
    variants: [
        { props: { alignment: 'center' }, style: { transform: 'translateX(-50%)' } },
        { props: { alignment: 'end' }, style: { transform: 'translateX(-100%)' } },
    ],
}));

const SummaryBand = styled(Box, {
    shouldForwardProp: omitProps('live'),
})<{ live: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.secondary.main, 55, palette.background.paper),
        borderRadius:
            `${kCardBorderRadiusPx}px ${kCardBorderRadiusPx}px ` +
            `${kSegmentedRowBorderRadiusPx}px ${kSegmentedRowBorderRadiusPx}px`,
        color: palette.secondary.contrastText,
        padding: theme.spacing(1.125, 1.5),
        variants: [
            {
                props: { live: true },
                style: {
                    backgroundColor: mixColor(palette.success.main, 12, palette.background.paper),
                    color: palette.text.primary,
                    ...theme.applyStyles('dark', {
                        backgroundColor:
                            mixColor(palette.success.main, 15, palette.background.paper),
                    }),
                },
            },
        ],
    };
});

const SwimlaneRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    columnGap: theme.spacing(1.5),
    display: 'grid',
    gridTemplateAreas: '"name hours" "track track"',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    padding: theme.spacing(1, 1.5),
    rowGap: theme.spacing(0.75),
    width: '100%',
    [theme.breakpoints.up('md')]: {
        gridTemplateAreas: '"name track hours"',
        gridTemplateColumns: kDesktopGridColumns,
        padding: theme.spacing(1.125, 1.5),
        rowGap: 0,
    },
}));

const TrackBar = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.m3.sheet, 75, palette.background.paper),
        borderRadius: kPillBorderRadius,
        boxShadow: `inset 0 0 0 1px ${mixColor(palette.divider, 60)}`,
        height: 12,
        minWidth: 0,
        position: 'relative',
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.m3.sheet, 85, palette.background.paper),
            boxShadow: 'none',
        }),
    };
});

const TrackGuide = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.divider, 85),
        bottom: 0,
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        width: 1,
        ...theme.applyStyles('dark', { backgroundColor: mixColor(palette.divider, 70) }),
    };
});

const ShiftCapsule = styled('div', {
    shouldForwardProp: omitProps('shiftState'),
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
                    backgroundColor: mixColor(palette.primary.main, 70, palette.background.paper),
                    ...theme.applyStyles('dark', {
                        backgroundColor:
                            mixColor(palette.primary.main, 60, palette.background.paper),
                    }),
                },
            },
            {
                props: { shiftState: 'past' },
                style: {
                    backgroundColor:
                        mixColor(palette.text.secondary, 78, palette.background.paper),
                    ...theme.applyStyles('dark', {
                        backgroundColor:
                            mixColor(palette.text.secondary, 68, palette.background.paper),
                    }),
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
