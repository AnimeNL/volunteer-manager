// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by `<ShiftDayGroupCard>`.
 */
interface ShiftDayGroupCardProps {
    /**
     * Day heading rendered in overline style at the top of the card.
     */
    dayLabel: React.ReactNode;

    /**
     * Surface tone: `'sheet'` (default, sunken inside a `background.paper` card) or `'paper'`
     * (elevated card resting directly on the page `m3.sheet`).
     */
    surface?: 'paper' | 'sheet';
}

/**
 * Day-grouped shift container card rendering an overline day heading above a hairline-divided
 * `<DayShiftList>` of `<ShiftActionRow>` items.
 */
export function ShiftDayGroupCard(props: React.PropsWithChildren<ShiftDayGroupCardProps>) {
    const { children, dayLabel, surface = 'sheet' } = props;

    return (
        <DayCardRoot surface={surface}>
            <Typography
                color="textSecondary"
                sx={{ display: 'block', mb: 0.25 }}
                variant="overline">
                {dayLabel}
            </Typography>
            <DayShiftList>
                {children}
            </DayShiftList>
        </DayCardRoot>
    );
}

const DayCardRoot = styled('div', {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'paper' | 'sheet' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.m3.sheet,
        borderRadius: theme.shape.borderRadius,
        padding: theme.spacing(1.25, 1.5),
        variants: [
            {
                props: { surface: 'paper' },
                style: {
                    backgroundColor: palette.background.paper,
                },
            },
        ],
    };
});

/**
 * Hairline-divided vertical list of shift rows inside `<ShiftDayGroupCard>`.
 */
const DayShiftList = styled('div')(({ theme }) => ({
    '& > :not(:first-child)': {
        borderTop: `1px solid ${mixColor((theme.vars || theme).palette.divider, 65)}`,
    },
}));

/**
 * Props accepted by `<ShiftActionRow>`.
 */
interface ShiftActionRowProps {
    /**
     * Right-aligned action button or control (such as a Swap or Claim pill button).
     */
    action: React.ReactNode;

    /**
     * Optional compact status chip rendered beside the primary label.
     */
    badge?: React.ReactNode;

    /**
     * Compact right-aligned metadata (such as a time range) placed immediately before `action`.
     */
    meta?: React.ReactNode;

    /**
     * Primary single-line label for the row.
     */
    primary: React.ReactNode;
}

/**
 * Compact single-line row pairing a primary label, optional status badge and metadata, and a
 * right-aligned pill action inside `<ShiftDayGroupCard>`.
 */
export function ShiftActionRow(props: ShiftActionRowProps) {
    const { action, badge, meta, primary } = props;

    return (
        <ShiftActionRowRoot>
            <Typography
                noWrap
                sx={{ flex: '1 1 auto', minWidth: 0 }}
                variant="body2">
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
        </ShiftActionRowRoot>
    );
}

const ShiftActionRowRoot = styled('div')(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1),
    minWidth: 0,
    padding: theme.spacing(0.75, 0),
    '&:last-child': {
        paddingBottom: 0,
    },
    [theme.breakpoints.up('sm')]: {
        gap: theme.spacing(1.5),
    },
}));
