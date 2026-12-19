// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Chip, { chipClasses } from '@mui/material/Chip';
import SyncIcon from '@mui/icons-material/Sync';
import Tooltip from '@mui/material/Tooltip';

import { LocalDateTime } from '@app/admin/components/LocalDateTime';
import { formatDuration } from '@lib/Temporal';

/**
 * Props accepted by the <FinanceUpdatedChip> component.
 */
interface FinanceUpdatedChipProps {
    /**
     * ISO 8601 string or date time representation of when the data was most recently updated.
     */
    updated: string;
}

/**
 * Displays a compact chip indicating how long ago the financial data was most recently updated,
 * with the exact local timestamp available in a tooltip.
 */
export function FinanceUpdatedChip(props: FinanceUpdatedChipProps) {
    const updatedAt = Temporal.ZonedDateTime.from(props.updated);
    const currentTime = Temporal.Now.zonedDateTimeISO(updatedAt.timeZoneId);
    const difference = updatedAt.since(currentTime, { largestUnit: 'years' });

    const relativeTime = formatDuration(difference, { compact: true });

    return (
        <Tooltip title={
            <>
                Updated{' '}
                <LocalDateTime dateTime={props.updated} format="dddd, MMMM Do [at] HH:mm" />
            </>
        }>
            <Chip size="small" icon={ <SyncIcon /> } label={relativeTime}
                  sx={{
                      color: 'text.secondary',
                      [`& .${chipClasses.icon}`]: { color: 'inherit' },
                  }} />
        </Tooltip>
    );
}
