// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext } from 'react';

import type { Theme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';

import { InteractiveSurface } from './InteractiveSurface';
import { ScheduleRowContent, type ScheduleListRowState, type ScheduleRowProgressColor,
    scheduleRowHoverVariants, scheduleRowStripeVariants,
    scheduleRowSurfaceVariants } from './ScheduleRowPrimitives';
import { mixColor, mutedRowSurface, omitProps } from '../lib/scheduleStyles';

import { kSegmentedRowBorderRadiusPx } from '../Constants';

export type { ScheduleListRowState };

/** Layout variant shared from `<ScheduleList>` to its child row items. */
export type ScheduleListVariant = 'conjoined' | 'segmented';

interface ScheduleListContextValue {
    muted: boolean;
    variant: ScheduleListVariant;
}

const ScheduleListContext = createContext<ScheduleListContextValue>({
    muted: false,
    variant: 'conjoined',
});

/** Returns the layout variant and muting state of the enclosing `<ScheduleList>`. */
export function useScheduleListContext(): ScheduleListContextValue {
    return useContext(ScheduleListContext);
}

/**
 * Props accepted by the `<ScheduleList>` component.
 */
interface ScheduleListProps {
    muted?: boolean;
    variant?: ScheduleListVariant;
}

/**
 * Shared dense list container for the schedule portal. Uses `conjoined` cards (default) for dense,
 * scannable timelines, rosters, and data tables, and M3 Expressive `segmented` stacks when rows
 * signal richer interaction (expandable rows, embedded actions, or top-level hub indexes).
 */
export function ScheduleList(props: React.PropsWithChildren<ScheduleListProps>) {
    const { children, muted = false, variant = 'conjoined' } = props;
    const parentContext = useScheduleListContext();
    const segmented = parentContext.variant === 'segmented';

    return (
        <ScheduleListContext value={{ muted, variant }}>
            { variant === 'segmented' &&
                <SegmentedListRoot spacing={0.375}>{children}</SegmentedListRoot> }
            { variant !== 'segmented' &&
                <ConjoinedListRoot muted={muted} segmented={segmented}>
                    {children}
                </ConjoinedListRoot> }
        </ScheduleListContext>
    );
}

/**
 * Props accepted by the `<ScheduleListRow>` component.
 */
interface ScheduleListRowProps {
    badge?: React.ReactNode;
    chevron?: boolean;
    href?: string;
    leading?: React.ReactNode;
    onClick?: () => void;
    progress?: number;
    progressColor?: ScheduleRowProgressColor;
    state?: ScheduleListRowState;
    striped?: boolean;
    subtitle?: React.ReactNode;
    title: React.ReactNode;
    trailing?: React.ReactNode;
    trailingAdornment?: React.ReactNode;

    /**
     * Optional intrinsic row height in pixels enabling `content-visibility: auto` for long flat
     * lists. Do not apply to expandable rows.
     */
    virtualizeHeight?: number;
}

/**
 * Dense, reusable schedule row supporting active live highlights with hairline progress tracks,
 * finished strikethrough states, striped surfaces, and optional link or click navigation.
 */
export function ScheduleListRow(props: ScheduleListRowProps) {
    const {
        badge, chevron = false, href, leading, onClick, progress, progressColor = 'primary',
        state, striped = false, subtitle, title, trailing, trailingAdornment, virtualizeHeight,
    } = props;

    const listContext = useScheduleListContext();
    const segmented = listContext.variant === 'segmented';
    const resolvedState = state ?? (listContext.muted && segmented ? 'muted' : 'default');

    const inner = (
        <ScheduleRowContent
            badge={badge}
            endAdornment={chevron
                ? <ChevronRightIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                : undefined}
            highlighted={resolvedState === 'active'}
            leading={leading}
            progress={progress}
            progressColor={progressColor}
            state={resolvedState}
            subtitle={subtitle}
            title={title}
            trailing={trailing}
            trailingAdornment={trailingAdornment} />
    );

    const surfaceProps = {
        'data-active': resolvedState === 'active' || undefined,
        hasSubtitle: !!subtitle,
        isHidden: striped,
        rowState: resolvedState,
        segmented,
        style: virtualizeHeight
            ? {
                containIntrinsicSize: `auto ${virtualizeHeight}px`,
                contentVisibility: 'auto' as const,
            }
            : undefined,
    };

    if (href) {
        return (
            <RowLink {...surfaceProps} href={href} onClick={onClick} surface="none">
                {inner}
            </RowLink>
        );
    }

    if (onClick) {
        return (
            <RowButton {...surfaceProps} onClick={onClick} type="button">
                {inner}
            </RowButton>
        );
    }

    return <RowStatic {...surfaceProps}>{inner}</RowStatic>;
}

const ConjoinedListRoot = styled(Box, {
    shouldForwardProp: omitProps('muted', 'segmented'),
})<{ muted: boolean; segmented: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.background.paper,
        borderRadius: theme.shape.borderRadius,
        overflow: 'hidden',
        '& > :not(:first-child)': { borderTop: `1px solid ${mixColor(palette.divider, 65)}` },
        '& > [data-active="true"] + [data-active="true"]': {
            borderTop: `1px solid ${mixColor(palette.secondary.contrastText, 12)}`,
        },
        '& > :not([data-active="true"]) + [data-active="true"]': { borderTop: 'none' },
        variants: [
            { props: { muted: true }, style: { backgroundColor: mutedRowSurface(theme) } },
            { props: { segmented: true }, style: { borderRadius: kSegmentedRowBorderRadiusPx } },
        ],
    };
});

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

interface RowSurfaceProps {
    hasSubtitle: boolean;
    isHidden: boolean;
    rowState: ScheduleListRowState;
    segmented?: boolean;
}

const omitRowProps = omitProps('hasSubtitle', 'isHidden', 'rowState', 'segmented');

function rowSurfaceStyles(theme: Theme) {
    return {
        display: 'flex',
        padding: theme.spacing(1.125, 1.5),
        textAlign: 'left' as const,
        textDecoration: 'none',
        width: '100%',
        variants: [
            { props: { hasSubtitle: true }, style: { padding: theme.spacing(1.25, 1.5) } },
            ...scheduleRowSurfaceVariants(theme),
            ...scheduleRowStripeVariants(theme),
        ],
    };
}

function rowInteractiveStyles(theme: Theme) {
    const baseSurface = rowSurfaceStyles(theme);

    return {
        ...baseSurface,
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        '&:hover': { backgroundColor: (theme.vars || theme).palette.action.hover },
        variants: [ ...baseSurface.variants, ...scheduleRowHoverVariants(theme) ],
    };
}

const RowLink = styled(InteractiveSurface, {
    shouldForwardProp: omitRowProps,
})<RowSurfaceProps>(({ theme }) => rowInteractiveStyles(theme));

const RowButton = styled(ButtonBase, {
    shouldForwardProp: omitRowProps,
})<RowSurfaceProps>(({ theme }) => rowInteractiveStyles(theme));

const RowStatic = styled(Box, {
    shouldForwardProp: omitRowProps,
})<RowSurfaceProps>(({ theme }) => rowSurfaceStyles(theme));
