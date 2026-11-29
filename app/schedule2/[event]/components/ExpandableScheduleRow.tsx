// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { cardHoverSurface, mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { useScheduleListVariant } from './ScheduleListContext';

/**
 * Display state of an `<ExpandableScheduleRow>`, matching `<ScheduleListRow>`.
 */
type ExpandableRowState = 'active' | 'default' | 'past';

/**
 * Props accepted by the `<ExpandableScheduleRow>` component.
 */
interface ExpandableScheduleRowProps {
    /**
     * Whether the row starts expanded. Defaults to `false`.
     */
    defaultExpanded?: boolean;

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
    state?: ExpandableRowState;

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
        defaultExpanded = false,
        id,
        leading,
        progress,
        state = 'default',
        title,
        trailing,
    } = props;

    const rootRef = useRef<HTMLDivElement>(null);
    const [ expanded, setExpanded ] = useState(defaultExpanded);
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
        ? Math.min(100, Math.max(0, progress))
        : undefined;

    const titleColor = isPast
        ? 'text.disabled'
        : (isHighlighted ? 'secondary.contrastText' : 'text.primary');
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
                                noWrap
                                sx={{
                                    color: titleColor,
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
                            <KeyboardArrowDownIcon
                                fontSize="small"
                                sx={{
                                    color: isPast
                                        ? 'text.disabled'
                                        : (expanded ? 'secondary.contrastText' : 'text.secondary'),
                                    transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                    transition: 'transform 220ms cubic-bezier(0.2, 0, 0, 1)',
                                }} />
                        </Stack>
                    </Stack>
                    { clampedProgress !== undefined &&
                        <RowProgress value={clampedProgress} variant="determinate" /> }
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
    rowState: ExpandableRowState;
    segmented: boolean;
}

const isStyleProp = (prop: PropertyKey) =>
    prop !== 'expanded' && prop !== 'rowState' && prop !== 'segmented';

const ExpandableRoot = styled(Box, {
    shouldForwardProp: isStyleProp,
})<ExpandableStyleProps>(({ expanded, rowState, segmented, theme }) => {
    const palette = (theme.vars || theme).palette;

    let backgroundColor = segmented ? palette.background.paper : 'transparent';
    if (rowState === 'past')
        backgroundColor = mutedRowSurface(theme);
    else if (rowState === 'active')
        backgroundColor = mixColor(palette.secondary.main, 65, palette.background.paper);

    if (expanded) {
        backgroundColor = rowState === 'past'
            ? mixColor(palette.secondary.main, 35, mutedRowSurface(theme))
            : mixColor(palette.secondary.main, 72, palette.background.paper);
    }

    return {
        backgroundColor,
        borderRadius: segmented ? 4 : 0,
        overflow: 'hidden',
        transition: 'background-color 220ms cubic-bezier(0.2, 0, 0, 1)',
    };
});

const HeaderButton = styled(ButtonBase, {
    shouldForwardProp: isStyleProp,
})<ExpandableStyleProps>(({ expanded, rowState, segmented, theme }) => {
    const palette = (theme.vars || theme).palette;

    let hoverBackground = palette.action.hover;
    if (!expanded && segmented && rowState === 'default')
        hoverBackground = cardHoverSurface(theme);
    else if (!expanded && rowState === 'active')
        hoverBackground = mixColor(palette.secondary.main, 80, palette.background.paper);
    else if (!expanded && rowState === 'past')
        hoverBackground = mixColor(palette.text.primary, 8, palette.m3.sheet);

    return {
        display: 'flex',
        padding: theme.spacing(1.125, 1.75),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',

        '&:hover': {
            backgroundColor: hoverBackground,
        },
    };
});

const RowProgress = styled(LinearProgress)(({ theme }) => ({
    backgroundColor: mixColor((theme.vars || theme).palette.text.primary, 10),
    height: 2,
    marginTop: theme.spacing(0.75),
}));
