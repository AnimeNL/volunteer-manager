// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ProgrammeTimeBlockId, ProgrammeViewData } from './programmeData';
import { ActionPillButton } from '../components/ActionPillButton';
import { Badge } from '../components/Badge';
import { ChronologicalProgramRow } from './ChronologicalProgramRow';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { ScheduleList } from '../components/ScheduleList';
import { SegmentedControl } from '../components/SegmentedControl';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kCollapseTimeoutMs, kPillBorderRadius } from '../Constants';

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

    const [ menuAnchor, setMenuAnchor ] = useState<HTMLElement | null>(null);
    const [ earlierOpen, setEarlierOpen ] = useState(false);
    const [ ongoingOpen, setOngoingOpen ] = useState(false);

    const handleViewChange = (nextView: 'areas' | 'program') => {
        void setView(nextView === defaultView ? null : nextView);
        if (nextView === 'areas') {
            void setDayParam(null);
            void setBlockParam(null);
        }
        void updateEventsView(nextView);
    };

    if (view === 'areas') {
        return (
            <Stack spacing={1.5} useFlexGap>
                <SegmentedControl
                    aria-label="Event view"
                    onChange={handleViewChange}
                    options={kViewOptions}
                    value={view} />
                {areasContent}
            </Stack>
        );
    }

    const days = programmeData?.days ?? [];
    const activeDay =
        days.find(day => day.dateKey === dayParam) ??
        days.find(day => day.dateKey === programmeData?.defaultDayKey) ??
        days[0];

    const activeBlock =
        activeDay?.blocks.find(block => block.id === blockParam) ??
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

    const currentIndex = activeDay && activeBlock
        ? sequence.findIndex(
            entry => entry.dayKey === activeDay.dateKey && entry.blockId === activeBlock.id)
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
        setEarlierOpen(false);
        setOngoingOpen(false);
    };

    const activeSessions = activeBlock?.sessions ?? [];
    const pastSessions = activeSessions.filter(session => session.state === 'past');
    const liveSessions = activeSessions.filter(session => session.state !== 'past');
    const hasCollapsedPast = pastSessions.length > 0 && liveSessions.length > 0;
    const visibleSessions = hasCollapsedPast ? liveSessions : activeSessions;

    const dayOptions = days.map(day => ({ label: day.label, value: day.dateKey }));

    return (
        <Stack spacing={1.5} useFlexGap>
            <SegmentedControl
                aria-label="Event view"
                onChange={handleViewChange}
                options={kViewOptions}
                value={view} />

            { !days.length &&
                <EmptyStateCard
                    description="No programme sessions have been announced yet."
                    icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }

            { !!activeDay &&
                <>
                    <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1.5}
                        sx={{
                            alignItems: { xs: 'stretch', sm: 'center' },
                            justifyContent: 'space-between',
                        }}
                        useFlexGap>
                        <Box sx={{ width: { xs: '100%', sm: 'auto' } }}>
                            <SegmentedControl
                                aria-label="Programme day"
                                onChange={dateKey => {
                                    void setDayParam(dateKey);
                                    void setBlockParam(null);
                                    setEarlierOpen(false);
                                    setOngoingOpen(false);
                                }}
                                options={dayOptions}
                                value={activeDay.dateKey} />
                        </Box>

                        { !!activeBlock &&
                            <Box sx={{ width: { xs: '100%', sm: 'auto' } }}>
                                <TimeBlockPillButton
                                    aria-controls={menuAnchor ? 'programme-block-menu' : undefined}
                                    aria-expanded={Boolean(menuAnchor)}
                                    aria-haspopup="menu"
                                    onClick={event => setMenuAnchor(event.currentTarget)}
                                    sx={{ width: { xs: '100%', sm: 'auto' } }}>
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
                                    </Stack>
                                    <KeyboardArrowDownIcon
                                        fontSize="small"
                                        sx={{ color: 'text.secondary' }} />
                                </TimeBlockPillButton>
                                <Menu
                                    anchorEl={menuAnchor}
                                    anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                                    id="programme-block-menu"
                                    onClose={() => setMenuAnchor(null)}
                                    open={Boolean(menuAnchor)}
                                    transformOrigin={{ horizontal: 'right', vertical: 'top' }}>
                                    { activeDay.blocks.map(block => {
                                        const selected = block.id === activeBlock.id;
                                        return (
                                            <MenuItem
                                                key={block.id}
                                                onClick={() => {
                                                    void setDayParam(activeDay.dateKey);
                                                    void setBlockParam(block.id);
                                                    setEarlierOpen(false);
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
                                </Menu>
                            </Box> }
                    </Stack>

                    { activeDay.ongoing.length > 0 &&
                        <Box>
                            <OngoingPillButton
                                aria-expanded={ongoingOpen}
                                onClick={() => setOngoingOpen(open => !open)}>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', minWidth: 0 }}>
                                    <Typography noWrap variant="subtitle2">
                                        Ongoing &amp; all-day spaces
                                    </Typography>
                                    <Typography color="textSecondary" variant="caption">
                                        {pluralize(activeDay.ongoing.length, 'space')}
                                    </Typography>
                                </Stack>
                                <ExpandChevron expanded={ongoingOpen} fontSize="small" />
                            </OngoingPillButton>
                            <Collapse
                                in={ongoingOpen}
                                timeout={kCollapseTimeoutMs}
                                unmountOnExit>
                                <Box sx={{ mt: 1 }}>
                                    <ScheduleList>
                                        { activeDay.ongoing.map(session => (
                                            <ChronologicalProgramRow
                                                key={session.timeslotId}
                                                eventSlug={eventSlug}
                                                session={session} />
                                        )) }
                                    </ScheduleList>
                                </Box>
                            </Collapse>
                        </Box> }

                    { !!activeBlock &&
                        <ScheduleList>
                            { hasCollapsedPast &&
                                <>
                                    <EarlierToggleRow
                                        aria-expanded={earlierOpen}
                                        onClick={() => setEarlierOpen(open => !open)}>
                                        <Stack
                                            direction="row"
                                            spacing={1}
                                            sx={{ alignItems: 'center', minWidth: 0 }}>
                                            <Typography
                                                color="textSecondary"
                                                noWrap
                                                sx={{ fontWeight: 500 }}
                                                variant="body2">
                                                Earlier events
                                            </Typography>
                                            <Typography
                                                color="textDisabled"
                                                noWrap
                                                variant="caption">
                                                {`${pastSessions.length} finished`}
                                            </Typography>
                                        </Stack>
                                        <ExpandChevron expanded={earlierOpen} fontSize="small" />
                                    </EarlierToggleRow>
                                    <Collapse
                                        in={earlierOpen}
                                        timeout={kCollapseTimeoutMs}
                                        unmountOnExit>
                                        <EarlierRowsContainer>
                                            { pastSessions.map(session => (
                                                <ChronologicalProgramRow
                                                    key={session.timeslotId}
                                                    eventSlug={eventSlug}
                                                    session={session} />
                                            )) }
                                        </EarlierRowsContainer>
                                    </Collapse>
                                </> }
                            { visibleSessions.map(session => (
                                <ChronologicalProgramRow
                                    key={session.timeslotId}
                                    eventSlug={eventSlug}
                                    session={session} />
                            )) }
                        </ScheduleList> }

                    { !activeBlock && !activeDay.ongoing.length &&
                        <EmptyStateCard
                            description="No timed sessions are scheduled for this day."
                            icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }

                    { sequence.length > 1 &&
                        <Stack
                            direction="row"
                            spacing={1}
                            sx={{ justifyContent: 'space-between' }}>
                            <ActionPillButton
                                disabled={!prevEntry}
                                onClick={() => prevEntry && navigateTo(prevEntry)}
                                size="small"
                                startIcon={ <ArrowBackIcon fontSize="small" /> }>
                                { prevEntry
                                    ? `Previous: ${formatNavLabel(prevEntry)}`
                                    : 'Previous' }
                            </ActionPillButton>
                            <ActionPillButton
                                disabled={!nextEntry}
                                endIcon={ <ArrowForwardIcon fontSize="small" /> }
                                onClick={() => nextEntry && navigateTo(nextEntry)}
                                size="small">
                                { nextEntry
                                    ? `Next: ${formatNavLabel(nextEntry)}`
                                    : 'Next' }
                            </ActionPillButton>
                        </Stack> }
                </> }
        </Stack>
    );
}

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

const OngoingPillButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.secondary.main, 22, palette.background.paper),
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        display: 'flex',
        justifyContent: 'space-between',
        minHeight: 38,
        padding: theme.spacing(1, 1.75),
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

const EarlierToggleRow = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mutedRowSurface(theme),
        color: palette.text.secondary,
        display: 'flex',
        justifyContent: 'space-between',
        padding: theme.spacing(1, 1.5),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:hover': {
            backgroundColor: palette.action.hover,
        },
    };
});

const EarlierRowsContainer = styled('div')(({ theme }) => ({
    '& > :not(:first-child)': {
        borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    },
}));
