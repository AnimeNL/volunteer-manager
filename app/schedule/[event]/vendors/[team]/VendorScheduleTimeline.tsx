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

import type { VendorScheduleTimeline, VendorScheduleTimelineDay, VendorTimelineRow,
    VendorTimelineShift, VendorTimelineTick } from '../vendorScheduleTimeline';
import { Badge } from '../../components/Badge';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { SegmentedControl } from '../../components/SegmentedControl';
import { TeamDot } from '../../components/TeamDot';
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

    const activeDayIndex = Math.max(0, days.findIndex(day => day.id === selectedDayId));
    const activeDay = days[activeDayIndex];

    const dayOptions = days.map(day => ({
        label: day.isToday ? `${day.shortLabel} · Today` : day.shortLabel,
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
                    <Stack direction="row" sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                    }}>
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

                    <Card sx={{ overflow: 'hidden' }}>
                        <AxisHeader ticks={activeDay.ticks} />
                        { activeDay.rows.map(row => (
                            <TimelineRow
                                key={row.vendorId}
                                nowMarker={activeDay.nowMarker}
                                row={row}
                                ticks={activeDay.ticks} />
                        )) }
                        { !!activeDay.nowMarker &&
                            <Stack direction="row" spacing={0.75} sx={{
                                alignItems: 'center',
                                borderTop: 1,
                                borderColor: 'divider',
                                px: 1.5,
                                py: 0.875,
                            }}>
                                <TeamDot colour="error.main" />
                                <Typography color="textSecondary" variant="caption">
                                    {`Now (${activeDay.nowMarker.label})`}
                                </Typography>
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
    nowMarker: VendorScheduleTimelineDay['nowMarker'];
    row: VendorTimelineRow;
    ticks: readonly VendorTimelineTick[];
}) {
    const { nowMarker, row, ticks } = props;

    return (
        <SwimlaneRow>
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

const SwimlaneRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    columnGap: theme.spacing(1.5),
    display: 'grid',
    gridTemplateAreas: '"name hours" "track track"',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    padding: theme.spacing(1, 1.5),
    rowGap: theme.spacing(0.75),
    [theme.breakpoints.up('md')]: {
        gridTemplateAreas: '"name track hours"',
        gridTemplateColumns: kDesktopGridColumns,
        padding: theme.spacing(1.125, 1.5),
        rowGap: 0,
    },
}));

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
