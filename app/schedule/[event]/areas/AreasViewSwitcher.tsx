// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase, { buttonBaseClasses } from '@mui/material/ButtonBase';
import CheckIcon from '@mui/icons-material/Check';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Divider from '@mui/material/Divider';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeSession, ProgrammeTimeBlockId, ProgrammeViewData } from './programmeData';
import { Badge } from '../components/Badge';
import { ChronologicalProgramRow } from './ChronologicalProgramRow';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ProgrammeFilterSheet } from './ProgrammeFilterSheet';
import { ScheduleList } from '../components/ScheduleList';
import { SegmentedControl } from '../components/SegmentedControl';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

import { updateEventsView } from './AreasActions';

/**
 * Props accepted by `<AreasViewSwitcher>`.
 */
interface AreasViewSwitcherProps {
    areasContent: React.ReactNode;
    defaultView: 'areas' | 'program';
    eventSlug: string;
    programmeData?: ProgrammeViewData;
}

/**
 * Flattened day-and-block entry used for Previous/Next chronological navigation.
 */
interface BlockSequenceEntry {
    blockId: ProgrammeTimeBlockId;
    blockLabel: string;
    dayKey: string;
    dayLabel: string;
}

const kViewOptions = [
    { label: 'Program', value: 'program' as const },
    { label: 'Areas', value: 'areas' as const },
];

function mergeChronologically(
    timed: readonly ProgrammeSession[],
    ongoing: readonly ProgrammeSession[]): ProgrammeSession[]
{
    if (!ongoing.length)
        return [ ...timed ];

    return [ ...timed, ...ongoing ].sort((lhs, rhs) =>
        lhs.startMs - rhs.startMs ||
        lhs.endMs - rhs.endMs ||
        lhs.title.localeCompare(rhs.title));
}

/**
 * Client switcher on `/areas` toggling between the chronological Program view and the
 * server-rendered Areas overview, synced to query parameters and user settings.
 */
export function AreasViewSwitcher(props: AreasViewSwitcherProps) {
    const { areasContent, defaultView, eventSlug, programmeData } = props;

    const [ view, setView ] = useQueryState(
        'view', parseAsStringLiteral([ 'areas', 'program' ] as const).withDefault(defaultView));
    const [ dayParam, setDayParam ] = useQueryState('day', parseAsString);
    const [ blockParam, setBlockParam ] = useQueryState('block', parseAsString);
    const [ allDay, setAllDay ] = useQueryState('allDay', parseAsBoolean.withDefault(false));

    const [ menuAnchor, setMenuAnchor ] = useState<HTMLElement | null>(null);
    const [ filterSheetOpen, setFilterSheetOpen ] = useState(false);

    const handleViewChange = (nextView: 'areas' | 'program') => {
        void setView(nextView === defaultView ? null : nextView);
        if (nextView === 'areas') {
            void setDayParam(null);
            void setBlockParam(null);
            void setAllDay(null);
        }
        void updateEventsView(nextView);
    };

    const handleAllDayToggle = () => {
        void setAllDay(allDay ? null : true);
    };

    if (view === 'areas') {
        return (
            <Stack spacing={1.5} useFlexGap>
                <Box sx={{ alignSelf: { lg: 'flex-start' }, width: { xs: '100%', lg: 'auto' } }}>
                    <SegmentedControl
                        aria-label="Event view"
                        onChange={handleViewChange}
                        options={kViewOptions}
                        value={view} />
                </Box>
                {areasContent}
            </Stack>
        );
    }

    const days = programmeData?.days ?? [];
    const activeDay =
        days.find(day => day.dateKey === dayParam) ??
        days.find(day => day.dateKey === programmeData?.defaultDayKey) ??
        days[0];

    const hasNow = Boolean(activeDay?.now);
    const isNowSelected = hasNow && (
        blockParam === 'now' ||
        (!blockParam && activeDay?.dateKey === programmeData?.defaultDayKey &&
            programmeData?.defaultBlockId === 'now')
    );

    const activeBlock =
        activeDay?.blocks.find(block => block.id === (isNowSelected
            ? activeDay.now?.blockId
            : blockParam)) ??
        (activeDay?.dateKey === programmeData?.defaultDayKey
            ? activeDay?.blocks.find(block => block.id === programmeData?.defaultBlockId)
            : undefined) ??
        activeDay?.blocks[0];

    const sequence: BlockSequenceEntry[] = [];
    for (const day of days) {
        for (const block of day.blocks) {
            sequence.push({
                blockId: block.id,
                blockLabel: block.label,
                dayKey: day.dateKey,
                dayLabel: day.label,
            });
        }
    }

    const activeBlockId = isNowSelected ? activeDay?.now?.blockId : activeBlock?.id;
    const currentIndex = activeDay && activeBlockId
        ? sequence.findIndex(
            entry => entry.dayKey === activeDay.dateKey && entry.blockId === activeBlockId)
        : -1;
    const prevEntry = currentIndex > 0 ? sequence[currentIndex - 1] : undefined;
    const nextEntry = currentIndex >= 0 && currentIndex < sequence.length - 1
        ? sequence[currentIndex + 1]
        : undefined;

    const formatNavLabel = (entry: BlockSequenceEntry) =>
        entry.dayKey === activeDay?.dateKey
            ? entry.blockLabel
            : `${entry.dayLabel} · ${entry.blockLabel}`;

    const navigateTo = (entry: BlockSequenceEntry) => {
        void setDayParam(entry.dayKey);
        void setBlockParam(entry.blockId);
    };

    const prevLabel = prevEntry ? formatNavLabel(prevEntry) : 'Start of programme';
    const nextLabel = nextEntry ? formatNavLabel(nextEntry) : 'End of programme';
    const dayOptions = days.map(day => ({ label: day.label, value: day.dateKey }));

    const activeOngoing = isNowSelected && activeDay?.now
        ? activeDay.now.ongoing
        : (activeBlock ? activeBlock.ongoing : (activeDay?.ongoing ?? []));

    const nowSessions = isNowSelected && activeDay?.now
        ? (allDay
            ? mergeChronologically(activeDay.now.sessions, activeDay.now.ongoing)
            : activeDay.now.sessions)
        : [];

    const blockSessions = !isNowSelected && activeBlock
        ? (allDay
            ? mergeChronologically(activeBlock.sessions, activeBlock.ongoing)
            : activeBlock.sessions)
        : [];

    const visibleCount = isNowSelected && activeDay?.now
        ? nowSessions.length + activeDay.now.lookahead.length
        : blockSessions.length;

    const renderTimeBlockTrigger = (
        <Box>
            <TimeBlockPillButton
                aria-controls={menuAnchor ? 'programme-block-menu' : undefined}
                aria-expanded={Boolean(menuAnchor)}
                aria-haspopup="menu"
                onClick={event => setMenuAnchor(event.currentTarget)}>
                { isNowSelected && !!activeDay?.now &&
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Badge
                            animation="pulse"
                            severity="primary"
                            surface="card"
                            variant="dot" />
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                            Now
                        </Typography>
                        <Badge
                            aria-label={pluralize(activeDay.now.count, 'event')}
                            count={activeDay.now.count}
                            severity="primary"
                            surface="card"
                            title={pluralize(activeDay.now.count, 'event')} />
                    </Stack> }
                { !isNowSelected && !!activeBlock &&
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <ScheduleOutlinedIcon
                            fontSize="small"
                            sx={{ color: 'text.secondary' }} />
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                            {activeBlock.label}
                        </Typography>
                        <Badge
                            aria-label={pluralize(activeBlock.count, 'event')}
                            count={activeBlock.count}
                            severity="secondary"
                            surface="card"
                            title={pluralize(activeBlock.count, 'event')} />
                    </Stack> }
                <KeyboardArrowDownIcon fontSize="small" sx={{ color: 'text.secondary' }} />
            </TimeBlockPillButton>
            { !!activeDay &&
                <Menu
                    anchorEl={menuAnchor}
                    anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                    id="programme-block-menu"
                    onClose={() => setMenuAnchor(null)}
                    open={Boolean(menuAnchor)}
                    transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                    { !!activeDay.now &&
                        <Box>
                            <MenuItem
                                onClick={() => {
                                    void setDayParam(activeDay.dateKey);
                                    void setBlockParam('now');
                                    setMenuAnchor(null);
                                }}
                                selected={isNowSelected}>
                                <Stack
                                    direction="row"
                                    spacing={2}
                                    sx={{
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        minWidth: 140,
                                        width: '100%',
                                    }}>
                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                        <Badge
                                            animation="pulse"
                                            severity="primary"
                                            surface={isNowSelected ? 'secondary' : 'card'}
                                            variant="dot" />
                                        <span>Now</span>
                                    </Stack>
                                    <Badge
                                        aria-label={pluralize(activeDay.now.count, 'event')}
                                        count={activeDay.now.count}
                                        severity="primary"
                                        surface={isNowSelected ? 'secondary' : 'card'} />
                                </Stack>
                            </MenuItem>
                            <Divider sx={{ my: 0.75 }} />
                        </Box> }
                    { activeDay.blocks.map(block => {
                        const selected = !isNowSelected && block.id === activeBlock?.id;
                        return (
                            <MenuItem
                                key={block.id}
                                onClick={() => {
                                    void setDayParam(activeDay.dateKey);
                                    void setBlockParam(block.id);
                                    setMenuAnchor(null);
                                }}
                                selected={selected}>
                                <Stack
                                    direction="row"
                                    spacing={2}
                                    sx={{
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        minWidth: 140,
                                        width: '100%',
                                    }}>
                                    <span>{block.label}</span>
                                    <Badge
                                        aria-label={pluralize(block.count, 'event')}
                                        count={block.count}
                                        severity={selected ? 'primary' : 'secondary'}
                                        surface={selected ? 'secondary' : 'card'} />
                                </Stack>
                            </MenuItem>
                        );
                    }) }
                </Menu> }
        </Box>
    );

    const renderAllDayChip = activeOngoing.length > 0 && (
        <AllDayToggleButton
            aria-pressed={allDay}
            onClick={handleAllDayToggle}
            selected={allDay}>
            { allDay && <CheckIcon fontSize="small" /> }
            { !allDay && <StorefrontOutlinedIcon fontSize="small" /> }
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
                All-day
            </Typography>
            <Badge
                aria-label={pluralize(activeOngoing.length, 'ongoing space')}
                count={activeOngoing.length}
                severity={allDay ? 'primary' : 'secondary'}
                surface={allDay ? 'secondary' : 'card'} />
        </AllDayToggleButton>
    );

    return (
        <Stack spacing={1.5} useFlexGap>
            { !days.length &&
                <>
                    <Box sx={{ alignSelf: { lg: 'flex-start' }, width: { xs: '100%', lg: 'auto' } }}>
                        <SegmentedControl
                            aria-label="Event view"
                            onChange={handleViewChange}
                            options={kViewOptions}
                            value={view} />
                    </Box>
                    <EmptyStateCard
                        description="No programme sessions have been announced yet."
                        icon={ <EventNoteOutlinedIcon fontSize="large" /> } />
                </> }

            { !!activeDay &&
                <>
                    <Stack
                        direction="row"
                        spacing={1.5}
                        sx={{
                            alignItems: 'center',
                            display: { xs: 'none', lg: 'flex' },
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                        }}
                        useFlexGap>
                        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                            <SegmentedControl
                                aria-label="Event view"
                                onChange={handleViewChange}
                                options={kViewOptions}
                                value={view} />
                            { dayOptions.length > 1 &&
                                <>
                                    <Divider orientation="vertical" flexItem sx={{ my: 0.75 }} />
                                    <SegmentedControl
                                        aria-label="Programme day"
                                        onChange={dateKey => {
                                            void setDayParam(dateKey);
                                            void setBlockParam(null);
                                        }}
                                        options={dayOptions}
                                        value={activeDay.dateKey} />
                                </> }
                        </Stack>

                        { (isNowSelected || !!activeBlock) &&
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                {renderAllDayChip}
                                {renderTimeBlockTrigger}
                            </Stack> }
                    </Stack>

                    <Stack
                        spacing={1.25}
                        sx={{ display: { xs: 'flex', lg: 'none' } }}
                        useFlexGap>
                        <SegmentedControl
                            aria-label="Event view"
                            onChange={handleViewChange}
                            options={kViewOptions}
                            value={view} />
                        { (isNowSelected || !!activeBlock) &&
                            <MobileSelectionBar
                                aria-expanded={filterSheetOpen}
                                onClick={() => setFilterSheetOpen(true)}>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', minWidth: 0 }}>
                                    { isNowSelected && !!activeDay.now &&
                                        <Badge
                                            animation="pulse"
                                            severity="primary"
                                            surface="card"
                                            variant="dot" /> }
                                    { !isNowSelected &&
                                        <ScheduleOutlinedIcon
                                            fontSize="small"
                                            sx={{ color: 'text.secondary', flexShrink: 0 }} /> }
                                    <Typography noWrap variant="caption" sx={{ fontWeight: 600 }}>
                                        {isNowSelected
                                            ? `Now · ${activeDay.label}`
                                            : `${activeDay.label} · ${activeBlock?.label}`}
                                    </Typography>
                                    <Badge
                                        aria-label={pluralize(visibleCount, 'event')}
                                        count={visibleCount}
                                        severity={isNowSelected ? 'primary' : 'secondary'}
                                        surface="card" />
                                </Stack>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', flexShrink: 0 }}>
                                    { activeOngoing.length > 0 && allDay &&
                                        <MobileAllDayChip>
                                            <CheckIcon sx={{ fontSize: 13 }} />
                                            <span>All-day</span>
                                        </MobileAllDayChip> }
                                    { activeOngoing.length > 0 && !allDay &&
                                        <Typography color="textSecondary" variant="caption">
                                            {`+${activeOngoing.length} all-day`}
                                        </Typography> }
                                    <TuneOutlinedIcon
                                        fontSize="small"
                                        sx={{ color: 'text.secondary' }} />
                                </Stack>
                            </MobileSelectionBar> }
                    </Stack>

                    <ProgrammeFilterSheet
                        activeBlockId={activeBlock?.id}
                        activeDay={activeDay}
                        allDay={allDay}
                        days={days}
                        isNowSelected={isNowSelected}
                        onClose={() => setFilterSheetOpen(false)}
                        onSelectBlock={nextBlockId => {
                            void setDayParam(activeDay.dateKey);
                            void setBlockParam(nextBlockId);
                            setFilterSheetOpen(false);
                        }}
                        onSelectDay={dateKey => {
                            void setDayParam(dateKey);
                            void setBlockParam(null);
                        }}
                        onToggleAllDay={enabled => void setAllDay(enabled ? true : null)}
                        ongoingCount={activeOngoing.length}
                        open={filterSheetOpen}
                        visibleCount={visibleCount} />

                    { isNowSelected && !!activeDay.now &&
                        <ScheduleList>
                            { nowSessions.map(session => (
                                <ChronologicalProgramRow
                                    key={session.timeslotId}
                                    eventSlug={eventSlug}
                                    session={session} />
                            )) }
                            { activeDay.now.lookahead.length > 0 &&
                                <>
                                    <LookaheadSubheader>
                                        {`${activeDay.now.lookaheadBlockLabel} · from ` +
                                            `${activeDay.now.lookaheadStartTime}`}
                                    </LookaheadSubheader>
                                    { activeDay.now.lookahead.map(session => (
                                        <ChronologicalProgramRow
                                            key={session.timeslotId}
                                            eventSlug={eventSlug}
                                            session={session} />
                                    )) }
                                </> }
                        </ScheduleList> }

                    { !isNowSelected && !!activeBlock &&
                        <ScheduleList>
                            { blockSessions.map(session => (
                                <ChronologicalProgramRow
                                    key={session.timeslotId}
                                    eventSlug={eventSlug}
                                    session={session} />
                            )) }
                        </ScheduleList> }

                    { !isNowSelected && !activeBlock && activeDay.ongoing.length > 0 &&
                        <ScheduleList>
                            { activeDay.ongoing.map(session => (
                                <ChronologicalProgramRow
                                    key={session.timeslotId}
                                    eventSlug={eventSlug}
                                    session={session} />
                            )) }
                        </ScheduleList> }

                    { !isNowSelected && !activeBlock && !activeDay.ongoing.length &&
                        <EmptyStateCard
                            description="No timed sessions are scheduled for this day."
                            icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }

                    { sequence.length > 1 &&
                        <BlockPagerBar>
                            <BlockPagerButton
                                align="left"
                                disabled={!prevEntry}
                                onClick={() => prevEntry && navigateTo(prevEntry)}>
                                <ChevronLeftIcon fontSize="small" sx={{ flexShrink: 0 }} />
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography
                                        component="div"
                                        sx={{
                                            display: 'block',
                                            lineHeight: 1.25,
                                            opacity: prevEntry ? 0.8 : 1,
                                        }}
                                        variant="caption">
                                        Previous
                                    </Typography>
                                    <Typography
                                        component="div"
                                        noWrap
                                        sx={{ display: 'block', fontWeight: 600 }}
                                        variant="caption">
                                        {prevLabel}
                                    </Typography>
                                </Box>
                            </BlockPagerButton>
                            <BlockPagerButton
                                align="right"
                                disabled={!nextEntry}
                                onClick={() => nextEntry && navigateTo(nextEntry)}>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography
                                        component="div"
                                        sx={{
                                            display: 'block',
                                            lineHeight: 1.25,
                                            opacity: nextEntry ? 0.8 : 1,
                                        }}
                                        variant="caption">
                                        Next
                                    </Typography>
                                    <Typography
                                        component="div"
                                        noWrap
                                        sx={{ display: 'block', fontWeight: 600 }}
                                        variant="caption">
                                        {nextLabel}
                                    </Typography>
                                </Box>
                                <ChevronRightIcon fontSize="small" sx={{ flexShrink: 0 }} />
                            </BlockPagerButton>
                        </BlockPagerBar> }
                </> }
        </Stack>
    );
}

const AllDayToggleButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.background.paper,
        borderRadius: kPillBorderRadius,
        boxShadow: `inset 0 0 0 1px ${palette.divider}`,
        color: palette.text.secondary,
        display: 'inline-flex',
        gap: theme.spacing(0.75),
        minHeight: 38,
        padding: theme.spacing(0, 1.5),
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor: palette.action.hover,
            color: palette.text.primary,
        },
        variants: [
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    boxShadow: 'none',
                    color: palette.secondary.contrastText,
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
                        color: palette.secondary.contrastText,
                    },
                },
            },
        ],
    };
});

const TimeBlockPillButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.secondary.main, 22, palette.background.paper),
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        display: 'inline-flex',
        gap: theme.spacing(1),
        justifyContent: 'space-between',
        minHeight: 38,
        padding: theme.spacing(0, 1.5),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor: mixColor(palette.secondary.main, 34, palette.background.paper),
        },
    };
});

const MobileSelectionBar = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.secondary.main, 22, palette.background.paper),
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        display: 'flex',
        gap: theme.spacing(1.5),
        justifyContent: 'space-between',
        minHeight: 38,
        padding: theme.spacing(0, 1.75),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: mixColor(palette.secondary.main, 34, palette.background.paper),
        },
    };
});

const MobileAllDayChip = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        ...theme.typography.caption,
        alignItems: 'center',
        backgroundColor: palette.secondary.main,
        borderRadius: kPillBorderRadius,
        color: palette.secondary.contrastText,
        display: 'inline-flex',
        fontWeight: 600,
        gap: theme.spacing(0.5),
        lineHeight: 1,
        padding: theme.spacing(0.375, 1),
    };
});

const LookaheadSubheader = styled('div')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mutedRowSurface(theme),
        color: palette.text.secondary,
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        padding: theme.spacing(0.75, 1.5),
    };
});

const BlockPagerBar = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.secondary.main,
        borderRadius: theme.shape.borderRadius,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        overflow: 'hidden',
    };
});

const BlockPagerButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'align',
})<{ align: 'left' | 'right' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        color: palette.secondary.contrastText,
        display: 'flex',
        gap: theme.spacing(1.25),
        justifyContent: 'flex-start',
        minWidth: 0,
        padding: theme.spacing(1.25, 1.5),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor:
                mixColor(palette.secondary.main, 88, palette.secondary.contrastText),
        },
        [`&.${buttonBaseClasses.disabled}`]: {
            color: mixColor(palette.secondary.contrastText, 38),
        },
        variants: [
            {
                props: { align: 'right' },
                style: {
                    borderLeft: `1px solid ${mixColor(palette.secondary.contrastText, 18)}`,
                    justifyContent: 'flex-end',
                    textAlign: 'right',
                },
            },
        ],
    };
});
