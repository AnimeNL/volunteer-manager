// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useDeferredValue, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CloseIcon from '@mui/icons-material/Close';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import IconButton from '@mui/material/IconButton';
import InputBase, { inputBaseClasses } from '@mui/material/InputBase';
import SearchIcon from '@mui/icons-material/Search';
import SearchOffOutlinedIcon from '@mui/icons-material/SearchOffOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import type { EventTicketHolder } from '../../../EventTickets';
import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { ScheduleListRow } from '../../../../components/ScheduleList';
import { ScheduleSection } from '../../../../components/ScheduleSection';
import { TooltipIconWrapper } from '@components/TooltipIconWrapper';
import { mixColor } from '../../../../lib/scheduleStyles';
import { normalizeString } from '@lib/StringScore';
import { pluralize } from '../../../../lib/format';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../../../../Constants';

/**
 * Props accepted by the `<TicketHoldersList>` component.
 */
interface TicketHoldersListProps {
    /**
     * Active ticket holders for the selected product, pre-sorted on the server.
     */
    holders: readonly EventTicketHolder[];
}

/**
 * Client-side filterable list of event ticket holders with diacritic-insensitive multi-token
 * matching over holder names and order numbers. Rows intentionally omit `virtualizeHeight` so
 * native browser Find-in-Page can locate every holder.
 */
export function TicketHoldersList(props: TicketHoldersListProps) {
    const { holders } = props;

    const inputRef = useRef<HTMLInputElement>(null);
    const [ query, setQuery ] = useState<string>('');
    const deferredQuery = useDeferredValue(query);

    const normalizedHolders = holders.map(holder => ({
        holder,
        normalizedName: normalizeString(holder.name),
        normalizedOrderNumber: normalizeString(holder.orderNumber),
    }));

    const trimmedQuery = deferredQuery.trim();
    const tokens = trimmedQuery
        ? normalizeString(trimmedQuery).split(/\s+/).filter(Boolean)
        : [];

    const filteredHolders = tokens.length > 0
        ? normalizedHolders
            .filter(({ normalizedName, normalizedOrderNumber }) =>
                tokens.every(token =>
                    normalizedName.includes(token) || normalizedOrderNumber.includes(token)))
            .map(({ holder }) => holder)
        : holders;

    const sectionTitle = tokens.length > 0
        ? `Ticket holders · ${filteredHolders.length} of ${holders.length}`
        : 'Ticket holders';

    function handleClear() {
        setQuery('');
        inputRef.current?.focus();
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Escape' && query.length > 0) {
            event.preventDefault();
            setQuery('');
        }
    }

    function handleBarMouseDown(event: React.MouseEvent) {
        const input = inputRef.current;
        if (input && document.activeElement === input && event.target !== input)
            event.preventDefault();
    }

    return (
        <Stack spacing={2} useFlexGap>
            <FilterBar
                onClick={() => inputRef.current?.focus()}
                onMouseDown={handleBarMouseDown}>
                <SearchIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
                <InputBase
                    autoComplete="off"
                    fullWidth
                    inputProps={{ 'aria-label': 'Filter ticket holders' }}
                    inputRef={inputRef}
                    onChange={event => setQuery(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Filter by name or order number…"
                    sx={{ [`& .${inputBaseClasses.input}`]: { p: 0 } }}
                    value={query} />
                { query.length > 0 &&
                    <IconButton
                        aria-label="Clear filter"
                        onClick={event => {
                            event.stopPropagation();
                            handleClear();
                        }}
                        onMouseDown={event => event.preventDefault()}
                        size="small"
                        sx={{ color: 'text.secondary' }}>
                        <CloseIcon fontSize="small" />
                    </IconButton> }
            </FilterBar>

            { filteredHolders.length === 0 &&
                <EmptyStateCard
                    action={
                        <Button onClick={handleClear} size="small" variant="outlined">
                            Clear filter
                        </Button>
                    }
                    description={`No ticket holders match “${trimmedQuery}”.`}
                    icon={ <SearchOffOutlinedIcon fontSize="large" /> } /> }

            { filteredHolders.length > 0 &&
                <ScheduleSection title={sectionTitle}>
                    { filteredHolders.map(holder =>
                        <ScheduleListRow
                            key={holder.id}
                            badge={
                                holder.count > 1 ? (
                                    <Tooltip title={pluralize(holder.count, 'ticket')}>
                                        <TooltipIconWrapper>
                                            <Chip
                                                aria-label={pluralize(holder.count, 'ticket')}
                                                color="primary"
                                                icon={
                                                    <ConfirmationNumberOutlinedIcon
                                                        fontSize="inherit" />
                                                }
                                                label={`${holder.count}×`}
                                                size="small" />
                                        </TooltipIconWrapper>
                                    </Tooltip>
                                ) : undefined
                            }
                            title={holder.name}
                            trailing={holder.orderNumber} /> ) }
                </ScheduleSection> }
        </Stack>
    );
}

const FilterBar = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.background.paper,
        border: `1px solid ${mixColor(palette.divider, 65)}`,
        borderRadius: kPillBorderRadius,
        color: palette.text.primary,
        cursor: 'text',
        display: 'flex',
        gap: theme.spacing(1),
        height: kHeaderBarHeightPx,
        minWidth: 0,
        paddingLeft: theme.spacing(1.75),
        paddingRight: theme.spacing(1),
        transition: theme.transitions.create([ 'border-color', 'background-color' ], {
            duration: theme.transitions.duration.short,
        }),

        '&:hover': {
            borderColor: palette.divider,
        },

        '&:focus-within': {
            borderColor: palette.primary.main,
        },
    };
});
