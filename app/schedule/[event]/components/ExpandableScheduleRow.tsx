// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext, useId } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import { type ScheduleRowAccent, ExpandChevron, ScheduleRowContent, scheduleRowHoverVariants,
    scheduleRowStripeVariants, scheduleRowSurfaceVariants } from './ScheduleRowPrimitives';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { useScheduleListContext } from './ScheduleListContext';
import { useScrollIntoViewOnExpand } from '../lib/useScrollIntoViewOnExpand';

import { kCollapseTimeoutMs } from '../Constants';

interface ExpandableScheduleGroupContextValue {
    activeValue: string | null;
    toggleValue: (value: string) => void;
}

const ExpandableScheduleGroupContext =
    createContext<ExpandableScheduleGroupContextValue | undefined>(undefined);

/**
 * Props accepted by `<ExpandableScheduleGroup>`.
 */
interface ExpandableScheduleGroupProps {
    /**
     * URL query parameter name storing the currently expanded row's value.
     */
    queryParam: string;
}

/**
 * Provides a single Nuqs-backed expansion subscription shared by all `<ExpandableScheduleRow>`
 * descendants in a list so N rows do not each subscribe independently.
 */
export function ExpandableScheduleGroup(
    props: React.PropsWithChildren<ExpandableScheduleGroupProps>)
{
    const { queryParam } = props;
    const [ activeValue, setActiveValue ] = useQueryState(queryParam, parseAsString);

    const toggleValue = (value: string) => {
        void setActiveValue(activeValue === value ? null : value);
    };

    const contextValue = { activeValue, toggleValue };

    return (
        <ExpandableScheduleGroupContext value={contextValue}>
            {props.children}
        </ExpandableScheduleGroupContext>
    );
}

/**
 * Props accepted by the `<ExpandableScheduleRow>` component.
 */
interface ExpandableScheduleRowProps {
    /**
     * Optional M3 analogous tile accent applied to non-subdued rows (e.g. shift category tones).
     */
    accent?: ScheduleRowAccent;

    /**
     * Whether expanding a `'default'` row applies the tonal `secondary.main` highlight. Defaults to
     * `true`. Set to `false` when `'active'` is the sole semantic highlight (e.g. unread Duty Book
     * entries) so expanding a read row stays on the neutral card surface.
     */
    highlightOnExpand?: boolean;

    /**
     * Optional DOM element ID for anchor linking.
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
     * URL query parameter value identifying this row.
     */
    queryValue: string;

    /**
     * Visual state of the row: `'default'`, `'active'` (live), `'muted'` (recessed without
     * strikethrough), or `'past'` (finished with strikethrough).
     */
    state?: ScheduleListRowState;

    /**
     * Whether to apply a subtle debossed hatch surface (e.g. for hidden incidents).
     */
    striped?: boolean;

    /**
     * Primary single-line label for the row header.
     */
    title: React.ReactNode;

    /**
     * Optional compact right-aligned metadata (e.g. tabular time range).
     */
    trailing?: React.ReactNode;

    /**
     * Optional adornment rendered immediately before `trailing`.
     */
    trailingAdornment?: React.ReactNode;
}

/**
 * Reusable M3 Expressive expandable schedule row that pops out smoothly into a rounded tonal card
 * when expanded inside a segmented `<ScheduleList>`, while keeping a consistent single-line header.
 */
export function ExpandableScheduleRow(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const {
        accent,
        children,
        highlightOnExpand = true,
        id,
        leading,
        progress,
        queryValue,
        state,
        striped = false,
        title,
        trailing,
        trailingAdornment,
    } = props;

    const panelId = useId();
    const listContext = useScheduleListContext();
    const segmented = listContext.variant === 'segmented';
    const resolvedState = state ?? (listContext.muted && segmented ? 'muted' : 'default');
    const isSubdued = resolvedState === 'past' || resolvedState === 'muted';
    const groupContext = useContext(ExpandableScheduleGroupContext);

    const expanded = groupContext?.activeValue === queryValue;
    const highlighted = (expanded && highlightOnExpand) || resolvedState === 'active';
    const { elementRef: rootRef, markUserToggle } =
        useScrollIntoViewOnExpand<HTMLDivElement>(expanded);

    const handleToggle = () => {
        markUserToggle();
        groupContext?.toggleValue(queryValue);
    };

    return (
        <ExpandableRoot
            accent={isSubdued ? undefined : accent}
            data-active={resolvedState === 'active' || undefined}
            expanded={expanded}
            highlightOnExpand={highlightOnExpand}
            id={id}
            isHidden={striped}
            ref={rootRef}
            rowState={resolvedState}
            segmented={segmented}>
            <HeaderButton
                accent={isSubdued ? undefined : accent}
                aria-controls={expanded ? panelId : undefined}
                aria-expanded={expanded}
                expanded={expanded}
                onClick={handleToggle}
                rowState={resolvedState}
                segmented={segmented}>
                <ScheduleRowContent
                    accent={isSubdued ? undefined : accent}
                    endAdornment={
                        <ExpandChevron
                            accent={isSubdued ? undefined : accent}
                            expanded={expanded}
                            fontSize="small"
                            highlighted={highlighted}
                            isActive={resolvedState === 'active'}
                            isPast={isSubdued} />
                    }
                    highlighted={highlighted}
                    leading={leading}
                    progress={progress}
                    state={resolvedState}
                    title={title}
                    trailing={trailing}
                    trailingAdornment={trailingAdornment} />
            </HeaderButton>
            <Collapse id={panelId} in={expanded} timeout={kCollapseTimeoutMs} unmountOnExit>
                {children}
            </Collapse>
        </ExpandableRoot>
    );
}

interface ExpandableStyleProps {
    accent?: ScheduleRowAccent;
    expanded: boolean;
    highlightOnExpand?: boolean;
    isHidden?: boolean;
    rowState: ScheduleListRowState;
    segmented: boolean;
}

const isStyleProp = (prop: PropertyKey) =>
    prop !== 'accent' &&
    prop !== 'expanded' &&
    prop !== 'highlightOnExpand' &&
    prop !== 'isHidden' &&
    prop !== 'rowState' &&
    prop !== 'segmented';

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
            ...scheduleRowSurfaceVariants(theme),
            {
                props: props => props.expanded &&
                    (props.highlightOnExpand || props.rowState === 'active'),
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 72, palette.background.paper),
                },
            },
            {
                props: props => props.expanded && !!props.highlightOnExpand &&
                    (props.rowState === 'muted' || props.rowState === 'past'),
                style: {
                    backgroundColor: mixColor(palette.secondary.main, 35, mutedRowSurface(theme)),
                },
            },
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: (props: ExpandableStyleProps) =>
                        props.accent === accent &&
                        props.rowState !== 'muted' &&
                        props.rowState !== 'past',
                    style: {
                        backgroundColor: palette.m3[accent].background,
                        color: palette.m3[accent].text,
                    },
                })),
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: (props: ExpandableStyleProps) =>
                        props.accent === accent &&
                        props.expanded &&
                        props.rowState !== 'muted' &&
                        props.rowState !== 'past',
                    style: {
                        backgroundColor: mixColor(
                            palette.m3[accent].text, 6, palette.m3[accent].background),
                    },
                })),
            ...scheduleRowStripeVariants(theme),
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
            ...scheduleRowHoverVariants(theme, /* whenCollapsed= */ true),
            ...([ 'tileAccentC', 'tileAccentD', 'tileAccentE', 'tileAccentF' ] as const).map(
                accent => ({
                    props: (props: ExpandableStyleProps) =>
                        props.accent === accent &&
                        !props.expanded &&
                        props.rowState !== 'muted' &&
                        props.rowState !== 'past',
                    style: {
                        '&:hover': {
                            backgroundColor: mixColor(
                                palette.m3[accent].text, 8, palette.m3[accent].background),
                        },
                    },
                })),
        ],
    };
});
