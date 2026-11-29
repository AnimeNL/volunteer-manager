// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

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
     * Optional leading adornment rendered before the title.
     */
    leading?: React.ReactNode;

    /**
     * Optional completion percentage (`0` to `100`) rendered as a 2px progress track beneath
     * non-past rows.
     */
    progress?: number;

    /**
     * Optional URL query parameter name managed via Nuqs. When paired with `queryValue`, the row's
     * expanded state is synced with `?<queryParam>=<queryValue>` and navigating to a matching URL
     * automatically expands and scrolls the row into view. Must only be used inside a `<Suspense>`
     * boundary so Instant Navigation prerendering does not suspend on search params.
     */
    queryParam?: string;

    /**
     * Optional URL query parameter value identifying this row when `queryParam` is set.
     */
    queryValue?: string;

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
    if (props.queryParam && props.queryValue) {
        return (
            <QuerySyncedExpandableScheduleRow
                {...props}
                queryParam={props.queryParam}
                queryValue={props.queryValue} />
        );
    }

    return <LocalExpandableScheduleRow {...props} />;
}

/**
 * `<ExpandableScheduleRow>` variant whose expanded state is synchronised with a URL query
 * parameter via Nuqs.
 */
function QuerySyncedExpandableScheduleRow(
    props: React.PropsWithChildren<ExpandableScheduleRowProps & {
        queryParam: string;
        queryValue: string;
    }>)
{
    const { queryParam, queryValue, ...viewProps } = props;

    const rootRef = useRef<HTMLDivElement>(null);
    const toggledByUserRef = useRef(false);
    const [ activeValue, setActiveValue ] = useQueryState(queryParam, parseAsString);

    const expanded = activeValue === queryValue;

    useEffect(() => {
        if (!expanded)
            return;

        if (toggledByUserRef.current) {
            toggledByUserRef.current = false;
            return;
        }

        const frameId = window.requestAnimationFrame(() => {
            rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        return () => window.cancelAnimationFrame(frameId);
    }, [ expanded ]);

    const handleToggle = () => {
        if (!expanded)
            toggledByUserRef.current = true;

        void setActiveValue(expanded ? null : queryValue);
    };

    return (
        <ExpandableScheduleRowView
            {...viewProps}
            expanded={expanded}
            onToggle={handleToggle}
            rootRef={rootRef} />
    );
}

/**
 * `<ExpandableScheduleRow>` variant backed by local component state when no query parameter is
 * configured.
 */
function LocalExpandableScheduleRow(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const [ expanded, setExpanded ] = useState(false);

    return (
        <ExpandableScheduleRowView
            {...props}
            expanded={expanded}
            onToggle={() => setExpanded(prev => !prev)} />
    );
}

interface ExpandableScheduleRowViewProps extends ExpandableScheduleRowProps {
    expanded: boolean;
    onToggle: () => void;
    rootRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Shared presentation layer for `<ExpandableScheduleRow>`.
 */
function ExpandableScheduleRowView(props: React.PropsWithChildren<ExpandableScheduleRowViewProps>) {
    const {
        children,
        expanded,
        leading,
        onToggle,
        progress,
        rootRef,
        state = 'default',
        title,
        trailing,
    } = props;

    const panelId = useId();
    const segmented = useScheduleListVariant() === 'segmented';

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
            ref={rootRef}
            rowState={state}
            segmented={segmented}>
            <HeaderButton
                aria-controls={panelId}
                aria-expanded={expanded}
                expanded={expanded}
                onClick={onToggle}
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
                            <ExpandChevron
                                expanded={expanded}
                                fontSize="small"
                                isActive={state === 'active'}
                                isPast={isPast} />
                        </Stack>
                    </Stack>
                    { clampedProgress !== undefined &&
                        <ScheduleRowProgress value={clampedProgress} variant="determinate" /> }
                </Box>
            </HeaderButton>
            <Collapse id={panelId} in={expanded} timeout={220} unmountOnExit>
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
    shouldForwardProp: prop => prop !== 'expanded' && prop !== 'isActive' && prop !== 'isPast',
})<{ expanded: boolean; isActive: boolean; isPast: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        color: palette.text.secondary,
        transform: 'rotate(0deg)',
        transition: theme.transitions.create('transform', {
            duration: theme.transitions.duration.short,
        }),
        variants: [
            {
                props: { isActive: true },
                style: {
                    color: palette.primary.main,
                },
            },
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
        padding: theme.spacing(1.125, 1.5),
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
