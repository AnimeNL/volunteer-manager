// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

/**
 * Props accepted by `<ShiftSummaryCard>`.
 */
interface ShiftSummaryCardProps {
    fullTime?: string;
    location?: string;
}

/**
 * Compact `m3.sheet` summary card displaying a shift's time range and optional location inside
 * confirmation dialogs.
 */
export function ShiftSummaryCard(props: ShiftSummaryCardProps) {
    const { fullTime, location } = props;
    if (!fullTime && !location)
        return null;

    return (
        <Stack spacing={0.75} sx={{ bgcolor: 'm3.sheet', borderRadius: 1.5, p: 1.5 }}>
            { !!fullTime &&
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                    <Typography color="textSecondary" variant="caption">
                        Time
                    </Typography>
                    <Typography sx={{ fontWeight: 500 }} variant="caption">
                        {fullTime}
                    </Typography>
                </Stack> }
            { !!location &&
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
                    <Typography color="textSecondary" variant="caption">
                        Location
                    </Typography>
                    <Typography sx={{ fontWeight: 500 }} variant="caption">
                        {location}
                    </Typography>
                </Stack> }
        </Stack>
    );
}
