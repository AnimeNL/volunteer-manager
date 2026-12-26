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

import type { VendorScheduleTimeline, VendorTimelineRow, VendorTimelineTick }
    from '../vendorScheduleTimeline';
import { Badge } from '../../components/Badge';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { SegmentedControl } from '../../components/SegmentedControl';
import { TeamDot } from '../../components/TeamDot';
import { mixColor, omitProps } from '../../lib/scheduleStyles';

import { kCardBorderRadiusPx, kPillBorderRadius, kSegmentedRowBorderRadiusPx }
    from '../../Constants';

const kDesktopGridColumns = '156px minmax(0, 1fr) 112px';
const kTimelineContainerName = 'vendor-timeline';
const kTrackContainerName = 'vendor-track';
const kDesktopContainerQuery = `@container ${kTimelineContainerName} (min-width: 640px)`;

type TickTier = 'anchor' | 'crowded' | 'primary' | 'secondary' | 'wide';

function resolveTickTier(index: number, ticks: readonly VendorTimelineTick[]): TickTier {
    if (index === 0 || index === ticks.length - 1)
        return 'anchor';

    const edgeDistance = Math.min(ticks[index].percent, 100 - ticks[index].percent);
    if (edgeDistance < 15)
        return 'wide';
    if (edgeDistance < 20)
        return 'crowded';
    if (ticks.length >= 5 && index % 2 === 1)
        return 'secondary';

    return 'primary';
}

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

                    <TimelineCard>
                        <AxisHeader ticks={activeDay.ticks} />
                        <Box sx={{ position: 'relative' }}>
                            <DesktopTrackOverlay aria-hidden="true">
                                <Box />
                                <TrackContainer>
                                    { activeDay.ticks.map((tick, index) =>
                                        tick.percent > 0 && tick.percent < 100 &&
                                            <GridLine
                                                key={`${tick.percent}-${tick.label}`}
                                                style={{ left: `${tick.percent}%` }}
                                                tier={resolveTickTier(index, activeDay.ticks)} />) }
                                </TrackContainer>
                                <Box />
                            </DesktopTrackOverlay>
                            <Box sx={{ position: 'relative', zIndex: 1 }}>
                                { activeDay.rows.map(row =>
                                    <TimelineRow
                                        key={row.vendorId}
                                        nowPercent={activeDay.nowPercent}
                                        row={row} />) }
                            </Box>
                            { activeDay.nowPercent !== undefined &&
                                <NowOverlay aria-hidden="true">
                                    <NowTrack>
                                        <NowCap style={{ left: `${activeDay.nowPercent}%` }} />
                                        <NowLine style={{ left: `${activeDay.nowPercent}%` }} />
                                    </NowTrack>
                                </NowOverlay> }
                        </Box>
                    </TimelineCard>
                </Stack> }
        </Stack>
    );
}

function AxisHeader(props: { ticks: readonly VendorTimelineTick[] }) {
    const { ticks } = props;
    return (
        <AxisHeaderRow>
            <AxisColumnLabel color="textSecondary" variant="caption">
                Team member
            </AxisColumnLabel>
            <TrackContainer sx={{ height: 18 }}>
                { ticks.map((tick, index) => {
                    const alignment = index === 0
                        ? 'start'
                        : (index === ticks.length - 1 ? 'end' : 'center');
                    return (
                        <AxisTick key={`${tick.percent}-${tick.label}`} alignment={alignment}
                                  style={{ left: `${tick.percent}%` }}
                                  tier={resolveTickTier(index, ticks)} variant="caption">
                            {tick.label}
                        </AxisTick>
                    );
                }) }
            </TrackContainer>
            <AxisColumnLabel align="right" color="textSecondary" variant="caption">
                Hours
            </AxisColumnLabel>
        </AxisHeaderRow>
    );
}

function TimelineRow(props: {
    nowPercent?: number;
    row: VendorTimelineRow;
}) {
    const { nowPercent, row } = props;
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
                { row.shifts.map(shift =>
                    <ShiftCapsule active={shift.state === 'active'} key={shift.id} style={{
                        left: `${shift.leftPercent}%`,
                        width: `${shift.widthPercent}%`,
                    }} />) }
                { nowPercent !== undefined &&
                    <MobileNowMarker style={{ left: `${nowPercent}%` }} /> }
            </TrackBar>
        </SwimlaneRow>
    );
}

const kTickTierVariants = [
    {
        props: { tier: 'wide' as const },
        style: { [`@container ${kTrackContainerName} (max-width: 600px)`]: { display: 'none' } },
    },
    {
        props: { tier: 'crowded' as const },
        style: { [`@container ${kTrackContainerName} (max-width: 440px)`]: { display: 'none' } },
    },
    {
        props: { tier: 'secondary' as const },
        style: { [`@container ${kTrackContainerName} (max-width: 300px)`]: { display: 'none' } },
    },
];

const TimelineCard = styled(Card)({
    borderTopLeftRadius: kSegmentedRowBorderRadiusPx,
    borderTopRightRadius: kSegmentedRowBorderRadiusPx,
    containerName: kTimelineContainerName,
    containerType: 'inline-size',
    overflow: 'hidden',
});

const AxisHeaderRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    borderBottom: `1px solid ${mixColor((theme.vars || theme).palette.divider, 35)}`,
    columnGap: theme.spacing(1.5),
    display: 'block',
    padding: theme.spacing(1.25, 1.5, 1),
    [kDesktopContainerQuery]: {
        display: 'grid',
        gridTemplateColumns: kDesktopGridColumns,
    },
}));

const AxisColumnLabel = styled(Typography)({
    display: 'none',
    fontWeight: 500,
    [kDesktopContainerQuery]: { display: 'block' },
});

const AxisTick = styled(Typography, {
    shouldForwardProp: omitProps('alignment', 'tier'),
})<{ alignment: 'center' | 'end' | 'start'; tier: TickTier }>(({ theme }) => ({
    color: (theme.vars || theme).palette.text.secondary,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1.2,
    position: 'absolute',
    top: 0,
    whiteSpace: 'nowrap',
    variants: [
        { props: { alignment: 'center' }, style: { transform: 'translateX(-50%)' } },
        { props: { alignment: 'end' }, style: { transform: 'translateX(-100%)' } },
        ...kTickTierVariants,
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

const DesktopTrackOverlay = styled('div')(({ theme }) => ({
    display: 'none',
    inset: 0,
    paddingInline: theme.spacing(1.5),
    pointerEvents: 'none',
    position: 'absolute',
    zIndex: 0,
    [kDesktopContainerQuery]: {
        columnGap: theme.spacing(1.5),
        display: 'grid',
        gridTemplateColumns: kDesktopGridColumns,
    },
}));

const NowOverlay = styled('div')(({ theme }) => ({
    display: 'block',
    inset: 0,
    paddingInline: theme.spacing(1.5),
    pointerEvents: 'none',
    position: 'absolute',
    zIndex: 2,
    [kDesktopContainerQuery]: {
        columnGap: theme.spacing(1.5),
        display: 'grid',
        gridTemplateColumns: kDesktopGridColumns,
    },
}));

const NowTrack = styled('div')({
    gridColumn: 2,
    height: '100%',
    position: 'relative',
});

const TrackContainer = styled('div')({
    containerName: kTrackContainerName,
    containerType: 'inline-size',
    height: '100%',
    position: 'relative',
});

const GridLine = styled('div', {
    shouldForwardProp: omitProps('tier'),
})<{ tier: TickTier }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.divider, 45),
        bottom: 0,
        position: 'absolute',
        top: 0,
        width: 1,
        ...theme.applyStyles('dark', { backgroundColor: mixColor(palette.divider, 35) }),
        variants: kTickTierVariants,
    };
});

const NowCap = styled('div')(({ theme }) => {
    const errorMain = (theme.vars || theme).palette.error.main;
    return {
        backgroundColor: errorMain,
        borderRadius: kPillBorderRadius,
        boxShadow: `0 0 0 3px ${mixColor(errorMain, 22)}`,
        height: 7,
        position: 'absolute',
        top: -4,
        transform: 'translateX(-50%)',
        width: 7,
    };
});

const NowLine = styled('div')(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.error.main,
    bottom: 0,
    display: 'none',
    opacity: 0.85,
    position: 'absolute',
    top: 0,
    transform: 'translateX(-50%)',
    width: 2,
    [kDesktopContainerQuery]: { display: 'block' },
}));

const SwimlaneRow = styled('div')(({ theme }) => ({
    alignItems: 'center',
    columnGap: theme.spacing(1.5),
    display: 'grid',
    gridTemplateAreas: '"name hours" "track track"',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    padding: theme.spacing(1.125, 1.5),
    rowGap: theme.spacing(0.75),
    width: '100%',
    '&:nth-of-type(even)': {
        backgroundColor: mixColor((theme.vars || theme).palette.primary.main, 4.5),
    },
    [kDesktopContainerQuery]: {
        gridTemplateAreas: '"name track hours"',
        gridTemplateColumns: kDesktopGridColumns,
        padding: theme.spacing(1, 1.5),
        rowGap: 0,
    },
}));

const TrackBar = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.m3.sheet, 75, palette.background.paper),
        borderRadius: kPillBorderRadius,
        boxShadow: `inset 0 0 0 1px ${mixColor(palette.divider, 60)}`,
        height: 10,
        minWidth: 0,
        position: 'relative',
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.m3.sheet, 85, palette.background.paper),
            boxShadow: 'none',
        }),
    };
});

const ShiftCapsule = styled('div', {
    shouldForwardProp: omitProps('active'),
})<{ active: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.primary.main, 70, palette.background.paper),
        borderRadius: kPillBorderRadius,
        bottom: 0,
        position: 'absolute',
        top: 0,
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.primary.main, 60, palette.background.paper),
        }),
        variants: [
            { props: { active: true }, style: { backgroundColor: palette.primary.main } },
        ],
    };
});

const MobileNowMarker = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: palette.error.main,
        borderRadius: kPillBorderRadius,
        bottom: -2,
        boxShadow: `0 0 0 2px ${palette.background.paper}`,
        pointerEvents: 'none',
        position: 'absolute',
        top: -2,
        transform: 'translateX(-50%)',
        width: 2,
        zIndex: 2,
        [kDesktopContainerQuery]: { display: 'none' },
    };
});
