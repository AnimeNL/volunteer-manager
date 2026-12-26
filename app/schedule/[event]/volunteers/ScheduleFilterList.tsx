// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';
import StarIcon from '@mui/icons-material/Star';

import { ExpandableScheduleGroup } from '../components/ExpandableScheduleRow';
import { FilterChip } from '../components/ScheduleChips';
import { ScheduleSection } from '../components/ScheduleSection';

const kFilterOptions = [ 'all', 'shifts', 'favourites' ] as const;
type ScheduleFilter = (typeof kFilterOptions)[number];

/**
 * Single pre-rendered schedule row passed across the Server-to-Client boundary so
 * `<VolunteerShiftDetails>` stays strictly server-rendered.
 */
interface ScheduleFilterRow {
    node: React.ReactNode;
    type: 'favourite' | 'shift';
}

/**
 * Day section containing pre-rendered schedule rows for client-side filtering.
 */
interface ScheduleFilterDay {
    dateKey: string;
    isPast: boolean;
    label: string;
    rows: ScheduleFilterRow[];
}

/**
 * Props accepted by `<ScheduleFilterList>`.
 */
interface ScheduleFilterListProps {
    days: ScheduleFilterDay[];
    openShiftsButton?: React.ReactNode;
}

/**
 * URL-synced client filter strip (`All`, `Shifts`, `Favourites`) wrapping pre-rendered day sections
 * on `/schedule/[event]/schedule` when a volunteer has both assigned shifts and favourited events.
 */
export function ScheduleFilterList(props: ScheduleFilterListProps) {
    const { days, openShiftsButton } = props;
    const [ filter, setFilter ] = useQueryState(
        'filter',
        parseAsStringLiteral(kFilterOptions).withDefault('all'));

    const selectFilter = (next: ScheduleFilter) => {
        void setFilter(next === 'all' ? null : next);
    };

    const visibleDays: ScheduleFilterDay[] = [];
    for (const day of days) {
        const rows = filter === 'all'
            ? day.rows
            : day.rows.filter(row => (filter === 'shifts' ? row.type === 'shift' : row.type === 'favourite'));
        if (rows.length > 0)
            visibleDays.push({ ...day, rows });
    }

    const firstPastIndex = visibleDays.findIndex(day => day.isPast);
    const openShiftsInsertIndex = firstPastIndex === -1 ? visibleDays.length : firstPastIndex;
    const showOpenShifts = !!openShiftsButton && filter !== 'favourites';

    const renderDay = (day: ScheduleFilterDay, index: number) => {
        const showPastDivider = index > 0 && day.isPast && !visibleDays[index - 1].isPast;
        return (
            <ScheduleSection
                key={day.dateKey}
                muted={day.isPast}
                showPastDivider={showPastDivider}
                title={day.label}
                variant="segmented">
                { day.rows.map(row => row.node) }
            </ScheduleSection>
        );
    };

    return (
        <Stack spacing={2} useFlexGap>
            <Stack
                aria-label="Filter schedule"
                direction="row"
                role="group"
                spacing={0.75}
                sx={{ flexWrap: 'wrap' }}
                useFlexGap>
                <FilterChip
                    active={filter === 'all'}
                    label="All"
                    onClick={() => selectFilter('all')} />
                <FilterChip
                    active={filter === 'shifts'}
                    icon={ <EventNoteOutlinedIcon fontSize="small" /> }
                    label="Shifts"
                    onClick={() => selectFilter('shifts')} />
                <FilterChip
                    active={filter === 'favourites'}
                    icon={ <StarIcon fontSize="small" /> }
                    label="Favourites"
                    onClick={() => selectFilter('favourites')} />
            </Stack>

            <ExpandableScheduleGroup queryParam="shift">
                { visibleDays.slice(0, openShiftsInsertIndex).map(renderDay) }
                { showOpenShifts && openShiftsButton }
                { visibleDays.slice(openShiftsInsertIndex).map((day, idx) =>
                    renderDay(day, openShiftsInsertIndex + idx)) }
            </ExpandableScheduleGroup>
        </Stack>
    );
}
