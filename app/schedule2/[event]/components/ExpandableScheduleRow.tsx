// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { createContext, useCallback, useContext, useId, useMemo } from 'react';

import { parseAsString, useQueryState } from 'nuqs';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { styled } from '@mui/material/styles';

import type { ScheduleListRowState } from './ScheduleListContext';
import { ScheduleRowContent, scheduleRowHoverVariants,
    scheduleRowSurfaceVariants } from './ScheduleRowPrimitives';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';
import { useScheduleListVariant } from './ScheduleListContext';
import { useScrollIntoViewOnExpand } from '../lib/useScrollIntoViewOnExpand';

interface ExpandableScheduleGroupContextValue {
    activeValue: string | null;
    toggleValue: (value: string) => void;
}

const ExpandableScheduleGroupContext =
    createContext<ExpandableScheduleGroupContextValue | undefined>(undefined);

/**
 * Provides a single Nuqs `useQueryState` subscription shared by all `<ExpandableScheduleRow>`
 * descendants in a list so N rows do not each subscribe independently.
 */
export function ExpandableScheduleGroup(
    props: React.PropsWithChildren<{ queryParam: string }>)
{
    const [ activeValue, setActiveValue ] = useQueryState(props.queryParam, parseAsString);

    const toggleValue = useCallback((value: string) => {
        void setActiveValue(current => (current === value ? null : value));
    }, [ setActiveValue ]);

    const value = useMemo(
        () => ({ activeValue, toggleValue }),
        [ activeValue, toggleValue ]);

    return (
        <ExpandableScheduleGroupContext.Provider value={value}>
            {props.children}
        </ExpandableScheduleGroupContext.Provider>
    );
}

/**
 * Props accepted by the `<ExpandableScheduleRow>` component.
 */
interface ExpandableScheduleRowProps {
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
     * URL query parameter name managed via Nuqs. Optional when nested inside an
     * `<ExpandableScheduleGroup queryParam="...">`.
     */
    queryParam?: string;

    /**
     * URL query parameter value identifying this row.
     */
    queryValue: string;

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
 * Individual `<ExpandableScheduleRow>` fallback when rendered outside `<ExpandableScheduleGroup>`.
 */
function StandaloneExpandableScheduleRow(
    props: React.PropsWithChildren<ExpandableScheduleRowProps & { queryParam: string }>)
{
    const [ activeValue, setActiveValue ] = useQueryState(props.queryParam, parseAsString);

    const toggleValue = useCallback((value: string) => {
        void setActiveValue(current => (current === value ? null : value));
    }, [ setActiveValue ]);

    const value = useMemo(
        () => ({ activeValue, toggleValue }),
        [ activeValue, toggleValue ]);

    return (
        <ExpandableScheduleGroupContext.Provider value={value}>
            <ExpandableScheduleRowInner {...props} />
        </ExpandableScheduleGroupContext.Provider>
    );
}

/**
 * Reusable M3 Expressive expandable schedule row that pops out smoothly into a rounded tonal card
 * when expanded inside a segmented `<ScheduleList>`, while keeping a consistent single-line header.
 */
export function ExpandableScheduleRow(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const groupContext = useContext(ExpandableScheduleGroupContext);
    if (!groupContext && props.queryParam) {
        return (
            <StandaloneExpandableScheduleRow {...props} queryParam={props.queryParam} />
        );
    }

    return <ExpandableScheduleRowInner {...props} />;
}

function ExpandableScheduleRowInner(props: React.PropsWithChildren<ExpandableScheduleRowProps>) {
    const {
        children,
        id,
        leading,
        progress,
        queryValue,
        state = 'default',
        title,
        trailing,
    } = props;

    const panelId = useId();
    const segmented = useScheduleListVariant() === 'segmented';
    const isPast = state === 'past';
    const groupContext = useContext(ExpandableScheduleGroupContext);

    const expanded = groupContext?.activeValue === queryValue;
    const { elementRef: rootRef, markUserToggle } =
        useScrollIntoViewOnExpand<HTMLDivElement>(expanded);

    const handleToggle = () => {
        markUserToggle();
        groupContext?.toggleValue(queryValue);
    };

    return (
        <ExpandableRoot
            data-active={state === 'active' || undefined}
            expanded={expanded}
            id={id}
            ref={rootRef}
            rowState={state}
            segmented={segmented}>
            <HeaderButton
                aria-controls={expanded ? panelId : undefined}
                aria-expanded={expanded}
                expanded={expanded}
                onClick={handleToggle}
                rowState={state}
                segmented={segmented}>
                <ScheduleRowContent
                    endAdornment={
                        <ExpandChevron
                            expanded={expanded}
                            fontSize="small"
                            isActive={state === 'active'}
                            isPast={isPast} />
                    }
                    highlighted={expanded || state === 'active'}
                    leading={leading}
                    progress={progress}
                    state={state}
                    title={title}
                    trailing={trailing} />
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
            ...scheduleRowSurfaceVariants(theme),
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
        variants: scheduleRowHoverVariants(theme, /* whenCollapsed= */ true),
    };
});
