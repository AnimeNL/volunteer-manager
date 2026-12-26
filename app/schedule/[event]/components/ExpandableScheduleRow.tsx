// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useContext, useId, useState } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import { styled } from '@mui/material/styles';

import { type ScheduleListRowState, useScheduleListContext } from './ScheduleList';
import { type ScheduleRowAccent, ExpandChevron, ScheduleRowContent, scheduleRowHoverVariants,
    scheduleRowStripeVariants, scheduleRowSurfaceVariants } from './ScheduleRowPrimitives';
import { mixColor, mutedRowSurface, omitProps } from '../lib/scheduleStyles';
import { useScrollIntoViewOnExpand } from '../lib/useScrollIntoViewOnExpand';

import { kCollapseTimeoutMs, kScheduleRowAccents } from '../Constants';

interface ExpandableScheduleGroupContextValue {
    activeValue: string | null;
    isDefaultActive: boolean;
    toggleValue: (value: string) => void;
}

const ExpandableScheduleGroupContext =
    createContext<ExpandableScheduleGroupContextValue | undefined>(undefined);

/**
 * Props accepted by `<ExpandableScheduleGroup>`.
 */
interface ExpandableScheduleGroupProps {
    /**
     * Optional row value expanded by default when the URL query parameter is unset. Does not
     * trigger scroll-into-view and stays collapsed once explicitly dismissed by the user.
     */
    defaultValue?: string;
    queryParam: string;
}

/**
 * Provides a single Nuqs-backed expansion subscription shared by all `<ExpandableScheduleRow>`
 * descendants in a list so N rows do not each subscribe independently.
 */
export function ExpandableScheduleGroup(
    props: React.PropsWithChildren<ExpandableScheduleGroupProps>)
{
    const { defaultValue, queryParam } = props;
    const [ queryValue, setQueryValue ] = useQueryState(queryParam, parseAsString);
    const [ dismissedDefault, setDismissedDefault ] = useState<string | null>(null);

    const isDefaultActive = queryValue === null && defaultValue !== undefined &&
        dismissedDefault !== defaultValue;
    const activeValue = queryValue ?? (isDefaultActive ? defaultValue : null);

    const toggleValue = (value: string) => {
        if (activeValue === value) {
            if (defaultValue !== undefined)
                setDismissedDefault(defaultValue);

            void setQueryValue(null);
        } else {
            void setQueryValue(value);
        }
    };

    return (
        <ExpandableScheduleGroupContext value={{ activeValue, isDefaultActive, toggleValue }}>
            {props.children}
        </ExpandableScheduleGroupContext>
    );
}

/**
 * Props accepted by the `<ExpandableScheduleRow>` component.
 */
interface ExpandableScheduleRowProps {
    accent?: ScheduleRowAccent;

    /**
     * Whether expanding a `'default'` row applies the tonal `secondary.main` highlight. Defaults to
     * `true`. Set to `false` when `'active'` is the sole semantic highlight (e.g. unread Duty Book
     * entries) so expanding a read row stays on the neutral card surface.
     */
    highlightOnExpand?: boolean;
    id?: string;
    leading?: React.ReactNode;
    progress?: number;
    queryValue: string;
    state?: ScheduleListRowState;
    striped?: boolean;
    title: React.ReactNode;
    trailing?: React.ReactNode;
    trailingAdornment?: React.ReactNode;
}

/**
 * Reusable M3 Expressive expandable schedule row that pops out smoothly into a rounded tonal card
 * when expanded inside a segmented `<ScheduleList>`, while keeping a consistent single-line header.
 */
export function ExpandableScheduleRow(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const {
        accent, children, highlightOnExpand = true, id, leading, progress, queryValue, state,
        striped = false, title, trailing, trailingAdornment,
    } = props;

    const panelId = useId();
    const listContext = useScheduleListContext();
    const segmented = listContext.variant === 'segmented';
    const resolvedState = state ?? (listContext.muted && segmented ? 'muted' : 'default');
    const isSubdued = resolvedState === 'past' || resolvedState === 'muted';
    const hasAccent = !isSubdued && !!accent;
    const groupContext = useContext(ExpandableScheduleGroupContext);

    const expanded = groupContext?.activeValue === queryValue;
    const highlighted = (expanded && highlightOnExpand) || resolvedState === 'active';
    const { elementRef: rootRef, markUserToggle } = useScrollIntoViewOnExpand<HTMLDivElement>(
        expanded, { enabled: !(groupContext?.isDefaultActive ?? false) });

    const handleToggle = () => {
        markUserToggle();
        groupContext?.toggleValue(queryValue);
    };

    return (
        <ExpandableRoot
            accent={hasAccent ? accent : undefined}
            data-active={resolvedState === 'active' || undefined}
            expanded={expanded}
            hasAccent={hasAccent}
            highlightOnExpand={highlightOnExpand}
            id={id}
            isHidden={striped}
            ref={rootRef}
            rowState={resolvedState}
            segmented={segmented}>
            <HeaderButton
                aria-controls={expanded ? panelId : undefined}
                aria-expanded={expanded}
                expanded={expanded}
                hasAccent={hasAccent}
                onClick={handleToggle}
                rowState={resolvedState}
                segmented={segmented}>
                <ScheduleRowContent
                    endAdornment={
                        <ExpandChevron
                            expanded={expanded}
                            hasAccent={hasAccent}
                            highlighted={highlighted}
                            isActive={resolvedState === 'active'}
                            isPast={isSubdued} />
                    }
                    hasAccent={hasAccent}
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
    hasAccent: boolean;
    highlightOnExpand?: boolean;
    isHidden?: boolean;
    rowState: ScheduleListRowState;
    segmented: boolean;
}

const omitExpandableProps = omitProps(
    'accent', 'expanded', 'hasAccent', 'highlightOnExpand', 'isHidden', 'rowState', 'segmented');

const ExpandableRoot = styled(Box, {
    shouldForwardProp: omitExpandableProps,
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
            ...kScheduleRowAccents.map(accent => ({
                props: { accent },
                style: {
                    '--row-accent-bg': palette.m3[accent].background,
                    '--row-accent-icon': palette.m3[accent].icon,
                    '--row-accent-text': palette.m3[accent].text,
                    backgroundColor: palette.m3[accent].background,
                    color: palette.m3[accent].text,
                },
            })),
            {
                props: { expanded: true, hasAccent: true },
                style: {
                    backgroundColor: mixColor('var(--row-accent-text)', 6, 'var(--row-accent-bg)'),
                },
            },
            ...scheduleRowStripeVariants(theme),
        ],
    };
});

const HeaderButton = styled(ButtonBase, {
    shouldForwardProp: omitExpandableProps,
})<Omit<ExpandableStyleProps, 'accent' | 'highlightOnExpand' | 'isHidden'>>(({ theme }) => ({
    display: 'flex',
    padding: theme.spacing(1.125, 1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',
    '&:hover': { backgroundColor: (theme.vars || theme).palette.action.hover },
    variants: [
        ...scheduleRowHoverVariants(theme, /* whenCollapsed= */ true),
        {
            props: { expanded: false, hasAccent: true },
            style: {
                '&:hover': {
                    backgroundColor: mixColor('var(--row-accent-text)', 8, 'var(--row-accent-bg)'),
                },
            },
        },
    ],
}));
