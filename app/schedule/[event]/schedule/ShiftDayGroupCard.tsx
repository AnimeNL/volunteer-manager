// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by `<ShiftDayGroupCard>`.
 */
interface ShiftDayGroupCardProps {
    dayLabel: React.ReactNode;
    surface?: 'paper' | 'sheet';
}

/**
 * Day-grouped shift container card rendering an overline day heading above a hairline-divided
 * list of `<ShiftActionRow>` items.
 */
export function ShiftDayGroupCard(props: React.PropsWithChildren<ShiftDayGroupCardProps>) {
    const { children, dayLabel, surface = 'sheet' } = props;

    return (
        <Box sx={{
            bgcolor: surface === 'paper' ? 'background.paper' : 'm3.sheet',
            borderRadius: 1,
            px: 1.5,
            py: 1.25,
        }}>
            <Typography color="textSecondary" sx={{ display: 'block', mb: 0.25 }} variant="overline">
                {dayLabel}
            </Typography>
            <Box sx={{
                '& > :not(:first-child)': {
                    borderTop: `1px solid ${mixColor('var(--mui-palette-divider)', 65)}`,
                },
            }}>
                {children}
            </Box>
        </Box>
    );
}

/**
 * Props accepted by `<ShiftActionRow>`.
 */
interface ShiftActionRowProps {
    action: React.ReactNode;
    badge?: React.ReactNode;
    meta?: React.ReactNode;
    primary: React.ReactNode;
}

/**
 * Compact single-line row pairing a primary label, optional status badge and metadata, and a
 * right-aligned pill action inside `<ShiftDayGroupCard>`.
 */
export function ShiftActionRow(props: ShiftActionRowProps) {
    const { action, badge, meta, primary } = props;

    return (
        <Stack direction="row" sx={{
            alignItems: 'center',
            gap: { xs: 1, sm: 1.5 },
            minWidth: 0,
            py: 0.75,
            '&:last-child': { pb: 0 },
        }}>
            <Typography noWrap sx={{ flex: '1 1 auto', minWidth: 0 }} variant="body2">
                {primary}
            </Typography>
            {badge}
            { !!meta &&
                <Typography
                    color="textSecondary"
                    sx={{
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}
                    variant="caption">
                    {meta}
                </Typography> }
            {action}
        </Stack>
    );
}
