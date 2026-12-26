// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';

import AddIcon from '@mui/icons-material/Add';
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
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeSession, ProgrammeTimeBlockId, ProgrammeViewData } from './programmeData';
import { Badge } from '../components/Badge';
import { ChronologicalProgramRow } from './ChronologicalProgramRow';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ProgrammeFilterSheet } from './ProgrammeFilterSheet';
import { ResponsiveLabel } from '../components/ResponsiveLabel';
import { ScheduleList } from '../components/ScheduleList';
import { SegmentedControl } from '../components/SegmentedControl';
import { compareSessions } from './programmeData';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kPillBorderRadius } from '../Constants';

import { updateEventsView } from './AreasActions';

/** Props accepted by `<AreasViewSwitcher>`. */
interface AreasViewSwitcherProps {
    areasContent: React.ReactNode;
    defaultView: 'areas' | 'program';
    eventSlug: string;
    programmeData?: ProgrammeViewData;
}

interface BlockSequenceEntry {
    blockId: ProgrammeTimeBlockId;
    blockLabel: string;
    dayFullLabel: string;
    dayKey: string;
    dayLabel: string;
}

const kViewOptions = [
    { label: 'Programme', value: 'program' as const },
    { label: 'Areas', value: 'areas' as const },
];

function mergeChronologically(
    timed: readonly ProgrammeSession[],
    ongoing: readonly ProgrammeSession[]): ProgrammeSession[]
{
    return ongoing.length ? [ ...timed, ...ongoing ].sort(compareSessions) : [ ...timed ];
}

function resolveProgrammeSelection(
    programmeData: ProgrammeViewData | undefined,
    dayParam: string | null,
    blockParam: string | null,
    allDay: boolean)
{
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
        for (const block of day.blocks)
            sequence.push({ blockId: block.id, blockLabel: block.label, dayFullLabel: day.fullLabel,
                dayKey: day.dateKey, dayLabel: day.label });
    }

    const activeBlockId = isNowSelected ? activeDay?.now?.blockId : activeBlock?.id;
    const currentIndex = activeDay && activeBlockId
        ? sequence.findIndex(
            entry => entry.dayKey === activeDay.dateKey && entry.blockId === activeBlockId)
        : -1;
    const activeOngoing = isNowSelected && activeDay?.now
        ? activeDay.now.ongoing
        : (activeBlock ? activeBlock.ongoing : (activeDay?.ongoing ?? []));
    const displayedSessions = isNowSelected && activeDay?.now
        ? (allDay
            ? mergeChronologically(activeDay.now.sessions, activeDay.now.ongoing)
            : activeDay.now.sessions)
        : activeBlock
            ? (allDay ? mergeChronologically(activeBlock.sessions, activeBlock.ongoing)
                : activeBlock.sessions)
            : (activeDay?.ongoing ?? []);
    const visibleCount = isNowSelected && activeDay?.now
        ? displayedSessions.length + activeDay.now.lookahead.length
        : (activeBlock ? displayedSessions.length : 0);

    return {
        activeBlock,
        activeDay,
        activeOngoing,
        days,
        displayedSessions,
        isNowSelected,
        nextEntry: currentIndex >= 0 && currentIndex < sequence.length - 1
            ? sequence[currentIndex + 1]
            : undefined,
        prevEntry: currentIndex > 0 ? sequence[currentIndex - 1] : undefined,
        sequence,
        visibleCount,
    };
}

/**
 * Client switcher on `/areas` toggling between the chronological Programme view and the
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

    const { activeBlock, activeDay, activeOngoing, days, displayedSessions, isNowSelected,
        nextEntry, prevEntry, sequence, visibleCount } = resolveProgrammeSelection(
        programmeData, dayParam, blockParam, allDay);

    const formatNavLabel = (entry: BlockSequenceEntry): { full: string; short?: string } =>
        entry.dayKey === activeDay?.dateKey
            ? { full: entry.blockLabel }
            : {
                full: `${entry.dayFullLabel} · ${entry.blockLabel}`,
                short: `${entry.dayLabel} · ${entry.blockLabel}`,
            };
    const selectDayBlock = (dateKey: string, nextBlockId: ProgrammeTimeBlockId | 'now') => {
        void setDayParam(dateKey);
        void setBlockParam(nextBlockId);
    };
    const fullDayOptions = days.map(day => ({ label: day.fullLabel, value: day.dateKey }));

    const renderSessionRows = (sessions: readonly ProgrammeSession[]) =>
        sessions.map(session => (
            <ChronologicalProgramRow
                key={session.timeslotId}
                eventSlug={eventSlug}
                session={session} />
        ));

    const renderMenuItem = (
        key: string,
        selected: boolean,
        label: string,
        count: number,
        isNow = false,
    ) => (
        <MenuItem
            key={key}
            onClick={() => {
                if (activeDay)
                    selectDayBlock(activeDay.dateKey, key as ProgrammeTimeBlockId | 'now');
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
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    { isNow &&
                        <Badge
                            animation="pulse"
                            severity="primary"
                            surface={selected ? 'secondary' : 'card'}
                            variant="dot" /> }
                    <span>{label}</span>
                </Stack>
                <Badge
                    aria-label={pluralize(count, 'event')}
                    count={count}
                    severity={isNow || selected ? 'primary' : 'secondary'}
                    surface={selected ? 'secondary' : 'card'} />
            </Stack>
        </MenuItem>
    );

    const pagerSides = [
        {
            align: 'left' as const,
            entry: prevEntry,
            heading: 'Previous',
            ...(prevEntry ? formatNavLabel(prevEntry) : { full: 'Start of programme' }),
        },
        {
            align: 'right' as const,
            entry: nextEntry,
            heading: 'Next',
            ...(nextEntry ? formatNavLabel(nextEntry) : { full: 'End of programme' }),
        },
    ];

    return (
        <Stack spacing={1.5} useFlexGap>
            <SegmentedControl
                aria-label="Event view"
                onChange={handleViewChange}
                options={kViewOptions}
                value={view} />

            { view === 'areas' && areasContent }

            { view !== 'areas' && !days.length &&
                <EmptyStateCard
                    description="No programme sessions have been announced yet."
                    icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }

            { view !== 'areas' && !!activeDay &&
                <>
                    <Stack
                        direction="row"
                        spacing={1.5}
                        sx={{
                            alignItems: 'center',
                            display: { xs: 'none', lg: 'flex' },
                            flexWrap: 'wrap',
                            justifyContent: fullDayOptions.length > 1
                                ? 'space-between'
                                : 'flex-end',
                        }}
                        useFlexGap>
                        { fullDayOptions.length > 1 &&
                            <SegmentedControl
                                aria-label="Programme day"
                                onChange={dateKey => {
                                    void setDayParam(dateKey);
                                    void setBlockParam(null);
                                }}
                                options={fullDayOptions}
                                value={activeDay.dateKey} /> }

                        { (isNowSelected || !!activeBlock) &&
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                { activeOngoing.length > 0 &&
                                    <ProgrammePillButton
                                        aria-pressed={allDay}
                                        onClick={() => void setAllDay(allDay ? null : true)}
                                        selected={allDay}>
                                        { allDay && <CheckIcon fontSize="small" /> }
                                        { !allDay &&
                                            <AddIcon
                                                fontSize="small"
                                                sx={{ color: 'primary.main' }} /> }
                                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                            All-day
                                        </Typography>
                                        <Badge
                                            aria-label={pluralize(
                                                activeOngoing.length, 'ongoing space')}
                                            count={activeOngoing.length}
                                            severity={allDay ? 'primary' : 'secondary'}
                                            surface={allDay ? 'secondary' : 'card'} />
                                    </ProgrammePillButton> }

                                <Box>
                                    <ProgrammePillButton
                                        aria-controls={menuAnchor
                                            ? 'programme-block-menu'
                                            : undefined}
                                        aria-expanded={Boolean(menuAnchor)}
                                        aria-haspopup="menu"
                                        onClick={event => setMenuAnchor(event.currentTarget)}>
                                        <Stack
                                            direction="row"
                                            spacing={1}
                                            sx={{ alignItems: 'center' }}>
                                            { isNowSelected && !!activeDay.now &&
                                                <Badge
                                                    animation="pulse"
                                                    severity="primary"
                                                    surface="card"
                                                    variant="dot" /> }
                                            { !isNowSelected && !!activeBlock &&
                                                <ScheduleOutlinedIcon
                                                    fontSize="small"
                                                    sx={{ color: 'text.secondary' }} /> }
                                            <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                                {isNowSelected ? 'Now' : activeBlock?.label}
                                            </Typography>
                                            <Badge
                                                aria-label={pluralize(
                                                    isNowSelected
                                                        ? (activeDay.now?.count ?? 0)
                                                        : (activeBlock?.count ?? 0),
                                                    'event')}
                                                count={isNowSelected
                                                    ? (activeDay.now?.count ?? 0)
                                                    : (activeBlock?.count ?? 0)}
                                                severity={isNowSelected ? 'primary' : 'secondary'}
                                                surface="card"
                                                title={pluralize(
                                                    isNowSelected
                                                        ? (activeDay.now?.count ?? 0)
                                                        : (activeBlock?.count ?? 0),
                                                    'event')} />
                                        </Stack>
                                        <KeyboardArrowDownIcon
                                            fontSize="small"
                                            sx={{ color: 'text.secondary' }} />
                                    </ProgrammePillButton>
                                    <Menu
                                        anchorEl={menuAnchor}
                                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                                        id="programme-block-menu"
                                        onClose={() => setMenuAnchor(null)}
                                        open={Boolean(menuAnchor)}
                                        transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                                        { !!activeDay.now &&
                                            <Box>
                                                {renderMenuItem(
                                                    'now', isNowSelected, 'Now',
                                                    activeDay.now.count, /* isNow= */ true)}
                                                <Divider sx={{ my: 0.75 }} />
                                            </Box> }
                                        { activeDay.blocks.map(block => renderMenuItem(
                                            block.id,
                                            !isNowSelected && block.id === activeBlock?.id,
                                            block.label, block.count)) }
                                    </Menu>
                                </Box>
                            </Stack> }
                    </Stack>

                    <Box sx={{ display: { xs: 'block', lg: 'none' } }}>
                        { (isNowSelected || !!activeBlock) &&
                            <ProgrammePillButton
                                aria-expanded={filterSheetOpen}
                                fullWidth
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
                                            ? `Now · ${activeDay.fullLabel}`
                                            : `${activeDay.fullLabel} · ${activeBlock?.label}`}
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
                                        <Stack
                                            component="span"
                                            direction="row"
                                            spacing={0.5}
                                            sx={{
                                                alignItems: 'center',
                                                bgcolor: 'secondary.main',
                                                borderRadius: kPillBorderRadius,
                                                color: 'secondary.contrastText',
                                                fontWeight: 600,
                                                lineHeight: 1,
                                                px: 1,
                                                py: 0.375,
                                                typography: 'caption',
                                            }}>
                                            <CheckIcon sx={{ fontSize: 13 }} />
                                            <span>All-day</span>
                                        </Stack> }
                                    { activeOngoing.length > 0 && !allDay &&
                                        <Typography
                                            color="textSecondary"
                                            sx={{ fontWeight: 500 }}
                                            variant="caption">
                                            {`+${activeOngoing.length} all-day`}
                                        </Typography> }
                                    <TuneOutlinedIcon
                                        fontSize="small"
                                        sx={{ color: 'text.secondary' }} />
                                </Stack>
                            </ProgrammePillButton> }
                    </Box>

                    <ProgrammeFilterSheet
                        activeBlockId={activeBlock?.id}
                        activeDay={activeDay}
                        allDay={allDay}
                        days={days}
                        isNowSelected={isNowSelected}
                        onClose={() => setFilterSheetOpen(false)}
                        onSelectBlock={nextBlockId => {
                            selectDayBlock(activeDay.dateKey, nextBlockId);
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

                    { ((isNowSelected && !!activeDay.now) || !!activeBlock ||
                        activeDay.ongoing.length > 0) &&
                        <ScheduleList>
                            {renderSessionRows(displayedSessions)}
                            { isNowSelected && !!activeDay.now &&
                                activeDay.now.lookahead.length > 0 &&
                                <>
                                    <LookaheadSubheader>
                                        {`${activeDay.now.lookaheadBlockLabel} · from ` +
                                            `${activeDay.now.lookaheadStartTime}`}
                                    </LookaheadSubheader>
                                    {renderSessionRows(activeDay.now.lookahead)}
                                </> }
                        </ScheduleList> }

                    { !isNowSelected && !activeBlock && !activeDay.ongoing.length &&
                        <EmptyStateCard
                            description="No timed sessions are scheduled for this day."
                            icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }

                    { sequence.length > 1 &&
                        <Box sx={{
                            bgcolor: 'secondary.main',
                            borderRadius: 1,
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            overflow: 'hidden',
                        }}>
                            { pagerSides.map(side => (
                                <BlockPagerButton
                                    key={side.align}
                                    align={side.align}
                                    disabled={!side.entry}
                                    onClick={() => side.entry &&
                                        selectDayBlock(side.entry.dayKey, side.entry.blockId)}>
                                    { side.align === 'left' &&
                                        <ChevronLeftIcon
                                            fontSize="small"
                                            sx={{ flexShrink: 0 }} /> }
                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography
                                            component="div"
                                            sx={{
                                                display: 'block',
                                                lineHeight: 1.25,
                                                opacity: side.entry ? 0.8 : 1,
                                            }}
                                            variant="caption">
                                            {side.heading}
                                        </Typography>
                                        <Typography
                                            component="div"
                                            noWrap
                                            sx={{ display: 'block', fontWeight: 600 }}
                                            variant="caption">
                                            <ResponsiveLabel full={side.full} short={side.short} />
                                        </Typography>
                                    </Box>
                                    { side.align === 'right' &&
                                        <ChevronRightIcon
                                            fontSize="small"
                                            sx={{ flexShrink: 0 }} /> }
                                </BlockPagerButton>
                            )) }
                        </Box> }
                </> }
        </Stack>
    );
}

const ProgrammePillButton = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'fullWidth' && prop !== 'selected',
})<{ fullWidth?: boolean; selected?: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.secondary.main, 22, palette.background.paper),
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        display: 'inline-flex',
        gap: theme.spacing(0.75),
        justifyContent: 'space-between',
        minHeight: 38,
        padding: theme.spacing(0, 1.5),
        transition: theme.transitions.create([ 'background-color', 'color' ], {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': {
            backgroundColor: mixColor(palette.secondary.main, 34, palette.background.paper),
        },
        variants: [
            {
                props: { fullWidth: true },
                style: {
                    display: 'flex',
                    gap: theme.spacing(1.5),
                    padding: theme.spacing(0, 1.75),
                    textAlign: 'left',
                    width: '100%',
                },
            },
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.secondary.main,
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

const LookaheadSubheader = styled('div')(({ theme }) => ({
    backgroundColor: mutedRowSurface(theme),
    color: (theme.vars || theme).palette.text.secondary,
    fontSize: theme.typography.caption.fontSize,
    fontWeight: 600,
    padding: theme.spacing(0.75, 1.5),
}));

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
