// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import { ScheduleRowProgress, clampProgress,
    useScheduleListVariant } from './ScheduleListContext';
import { cardHoverSurface, mixColor, mutedRowSurface } from '../lib/scheduleStyles';

/**
 * Props accepted by the `<ExpandableScheduleRow>` component.
 */
interface ExpandableScheduleRowProps {
    /**
     * Optional DOM anchor ID. When the page URL hash matches `#<id>`, the row automatically
     * expands and scrolls into view.
     */
    id?: string;

    /**
     * Optional leading adornment rendered before the title.
     */
    leading?: React.ReactNode;

    /**
     * Optional completion percentage (`0` to `100`) rendered as a 2px progress track beneath
     * non-past rows.
     */
    progress?: number;

    /**
     * Visual state of the row: `'default'`, `'active'` (live), or `'past'` (finished).
     */
    state?: ScheduleListRowState;

    /**
     * Primary single-line label for the row header.
     */
    title: React.ReactNode;

    /**
     * Optional compact right-aligned metadata (e.g. tabular time range).
     */
    trailing?: React.ReactNode;
}

/**
 * Reusable M3 Expressive expandable schedule row that pops out smoothly into a rounded tonal card
 * when expanded inside a segmented `<ScheduleList>`, while keeping a consistent single-line header.
 */
export function ExpandableScheduleRow(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const {
        children,
        id,
        leading,
        progress,
        state = 'default',
        title,
        trailing,
    } = props;

    const rootRef = useRef<HTMLDivElement>(null);
    const [ expanded, setExpanded ] = useState(false);
    const segmented = useScheduleListVariant() === 'segmented';

    useEffect(() => {
        if (!id)
            return;

        let frameId: number | undefined;
        const syncHash = () => {
            if (window.location.hash !== `#${id}`)
                return;

            setExpanded(true);
            frameId = window.requestAnimationFrame(() => {
                rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
        };

        syncHash();
        window.addEventListener('hashchange', syncHash);
        return () => {
            window.removeEventListener('hashchange', syncHash);
            if (frameId !== undefined)
                window.cancelAnimationFrame(frameId);
        };
    }, [ id ]);

    const isPast = state === 'past';
    const isHighlighted = expanded || state === 'active';
    const clampedProgress = !isPast && typeof progress === 'number'
        ? clampProgress(progress)
        : undefined;

    const trailingColor = isPast
        ? 'textDisabled'
        : (isHighlighted ? 'primary' : 'textSecondary');

    return (
        <ExpandableRoot
            data-active={state === 'active' || undefined}
            expanded={expanded}
            id={id}
            ref={rootRef}
            rowState={state}
            segmented={segmented}>
            <HeaderButton
                aria-expanded={expanded}
                expanded={expanded}
                onClick={() => setExpanded(prev => !prev)}
                rowState={state}
                segmented={segmented}>
                <Box sx={{ minWidth: 0, width: '100%' }}>
                    <Stack direction="row" spacing={1.5} sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minWidth: 0,
                    }}>
                        { !!leading &&
                            <Box sx={{
                                alignItems: 'center',
                                display: 'inline-flex',
                                flexShrink: 0,
                            }}>
                                {leading}
                            </Box> }
                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                            <Typography
                                color={isPast ? 'textDisabled' : 'textPrimary'}
                                noWrap
                                sx={{
                                    color: !isPast && isHighlighted
                                        ? 'secondary.contrastText'
                                        : undefined,
                                    fontWeight: isHighlighted && !isPast ? 600 : undefined,
                                    lineHeight: 1.35,
                                    textDecoration: isPast ? 'line-through' : undefined,
                                }}
                                variant="body2">
                                {title}
                            </Typography>
                        </Box>
                        <Stack direction="row" spacing={0.75} sx={{
                            alignItems: 'center',
                            flexShrink: 0,
                        }}>
                            { !!trailing &&
                                <Typography
                                    color={trailingColor}
                                    sx={{
                                        fontVariantNumeric: 'tabular-nums',
                                        fontWeight: isHighlighted && !isPast ? 600 : undefined,
                                        lineHeight: 1.35,
                                        textDecoration: isPast ? 'line-through' : undefined,
                                        whiteSpace: 'nowrap',
                                    }}
                                    variant="caption">
                                    {trailing}
                                </Typography> }
                            <ExpandChevron expanded={expanded} fontSize="small" isPast={isPast} />
                        </Stack>
                    </Stack>
                    { clampedProgress !== undefined &&
                        <ScheduleRowProgress value={clampedProgress} variant="determinate" /> }
                </Box>
            </HeaderButton>
            <Collapse in={expanded} timeout={220} unmountOnExit>
                {children}
            </Collapse>
        </ExpandableRoot>
    );
}

interface ExpandableStyleProps {
    expanded: boolean;
    rowState: ScheduleListRowState;
    segmented: boolean;
}

const isStyleProp = (prop: PropertyKey) =>
    prop !== 'expanded' && prop !== 'rowState' && prop !== 'segmented';

const ExpandChevron = styled(KeyboardArrowDownIcon, {
    shouldForwardProp: prop => prop !== 'expanded' && prop !== 'isPast',
})<{ expanded: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.secondary,
        transform: 'rotate(0deg)',
        transition: theme.transitions.create('transform', {
            duration: theme.transitions.duration.short,
        }),
        variants: [
            {
                props: { expanded: true },
                style: {
                    color: palette.secondary.contrastText,
                    transform: 'rotate(180deg)',
                },
            },
            {
                props: { isPast: true },
                style: {
                    color: palette.text.disabled,
                },
            },
        ],
    };
});

const ExpandableRoot = styled(Box, {
    shouldForwardProp: isStyleProp,
})<ExpandableStyleProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: 'transparent',
        borderRadius: 0,
        overflow: 'hidden',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.short,
        }),
        variants: [
            {
                props: { segmented: true },
                style: {
                    backgroundColor: palette.background.paper,
                    borderRadius: 4,
                },
            },
            {
                props: { rowState: 'past' },
                style: {
                    backgroundColor: mutedRowSurface(theme),
                },
            },
            {
                props: { rowState: 'active' },
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 65, palette.background.paper),
                },
            },
            {
                props: { expanded: true },
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 72, palette.background.paper),
                },
            },
            {
                props: { expanded: true, rowState: 'past' },
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 35, mutedRowSurface(theme)),
                },
            },
        ],
    };
});

const HeaderButton = styled(ButtonBase, {
    shouldForwardProp: isStyleProp,
})<ExpandableStyleProps>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        display: 'flex',
        padding: theme.spacing(1.125, 1.75),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',

        '&:hover': {
            backgroundColor: palette.action.hover,
        },
        variants: [
            {
                props: { expanded: false, rowState: 'default', segmented: true },
                style: {
                    '&:hover': {
                        backgroundColor: cardHoverSurface(theme),
                    },
                },
            },
            {
                props: { expanded: false, rowState: 'active' },
                style: {
                    '&:hover': {
                        backgroundColor:
                            mixColor(palette.secondary.main, 80, palette.background.paper),
                    },
                },
            },
            {
                props: { expanded: false, rowState: 'past' },
                style: {
                    '&:hover': {
                        backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet),
                    },
                },
            },
        ],
    };
});
