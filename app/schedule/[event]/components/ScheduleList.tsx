// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';

import type { ScheduleListVariant } from './ScheduleListContext';
import { ScheduleListContext, useScheduleListContext } from './ScheduleListContext';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';

import { kSegmentedRowBorderRadiusPx } from '../Constants';

export { ScheduleListRow } from './ScheduleListRow';

/**
 * Props accepted by the <ScheduleList> component.
 */
interface ScheduleListProps {
    /**
     * Whether to render a recessed, muted container for past, finished, or closed groups.
     */
    muted?: boolean;

    /**
     * Layout presentation: `'conjoined'` (default) groups rows inside a single rounded card with
     * hairline dividers, while `'segmented'` stacks individual rounded tiles with a 3px gap.
     */
    variant?: ScheduleListVariant;
}

/**
 * Shared dense list container for the schedule portal. Supports conjoined cards for grouped events
 * and M3 Expressive segmented stacks for top-level entity indexes.
 */
export function ScheduleList(props: React.PropsWithChildren<ScheduleListProps>) {
    const { children, muted = false, variant = 'conjoined' } = props;
    const parentContext = useScheduleListContext();
    const segmented = parentContext.variant === 'segmented';

    return (
        <ScheduleListContext value={{ muted, variant }}>
            { variant === 'segmented' &&
                <SegmentedListRoot spacing={0.375}>
                    {children}
                </SegmentedListRoot> }
            { variant !== 'segmented' &&
                <ConjoinedListRoot muted={muted} segmented={segmented}>
                    {children}
                </ConjoinedListRoot> }
        </ScheduleListContext>
    );
}

/**
 * Conjoined rounded card container with state-aware hairline dividers between child rows.
 */
const ConjoinedListRoot = styled(Box, {
    shouldForwardProp: prop => prop !== 'muted' && prop !== 'segmented',
})<{ muted: boolean; segmented: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.paper,
        borderRadius: theme.shape.borderRadius,
        overflow: 'hidden',

        '& > :not(:first-child)': {
            borderTop: `1px solid ${mixColor(palette.divider, 65)}`,
        },

        '& > [data-active="true"] + [data-active="true"]': {
            borderTop: `1px solid ${mixColor(palette.secondary.contrastText, 12)}`,
        },

        '& > :not([data-active="true"]) + [data-active="true"]': {
            borderTop: 'none',
        },

        variants: [
            {
                props: { muted: true },
                style: {
                    backgroundColor: mutedRowSurface(theme),
                },
            },
            {
                props: { segmented: true },
                style: {
                    borderRadius: kSegmentedRowBorderRadiusPx,
                },
            },
        ],
    };
});

/**
 * M3 Expressive segmented stack applying 12px outer corners to the first and last child rows.
 */
const SegmentedListRoot = styled(Stack)(({ theme }) => ({
    '& > :first-child': {
        borderTopLeftRadius: theme.shape.borderRadius,
        borderTopRightRadius: theme.shape.borderRadius,
    },

    '& > :last-child': {
        borderBottomLeftRadius: theme.shape.borderRadius,
        borderBottomRightRadius: theme.shape.borderRadius,
    },
}));
