// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useDeferredValue, useRef, useState } from 'react';

import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import SearchOffOutlinedIcon from '@mui/icons-material/SearchOffOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import type { EventTicketHolder } from '../../../EventTickets';
import { Badge } from '../../../../components/Badge';
import { EmptyStateCard } from '../../../../components/EmptyStateCard';
import { ScheduleListRow } from '../../../../components/ScheduleList';
import { ScheduleSection } from '../../../../components/ScheduleSection';
import { SearchField } from '../../../../components/SearchField';
import { TooltipIconWrapper } from '@components/TooltipIconWrapper';
import { normalizeString } from '@lib/StringScore';
import { pluralize } from '../../../../lib/format';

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

    return (
        <Stack spacing={2} useFlexGap>
            <SearchField
                ariaLabel="Filter ticket holders"
                endAdornment={tokens.length > 0 ? (
                    <Badge
                        aria-label={`${filteredHolders.length} matching`}
                        count={filteredHolders.length}
                        severity="secondary"
                        surface="card" />
                ) : undefined}
                inputRef={inputRef}
                onChange={setQuery}
                placeholder="Filter by name or order number…"
                value={query} />

            { filteredHolders.length === 0 &&
                <EmptyStateCard
                    action={
                        <Button
                            color="secondary"
                            onClick={handleClear}
                            size="small"
                            variant="contained">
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
                                                variant="tonal" />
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
