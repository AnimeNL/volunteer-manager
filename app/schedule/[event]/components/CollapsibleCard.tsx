// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ExpandChevron } from './ScheduleRowPrimitives';
import { mutedRowSurface } from '../lib/scheduleStyles';

import { kCollapseTimeoutMs, kSegmentedRowBorderRadiusPx } from '../Constants';

/**
 * Surface tone presets supported by `<CollapsibleCard>`.
 */
type CollapsibleCardSurface = 'card' | 'error' | 'muted' | 'segmented';

/**
 * Props accepted by `<CollapsibleCard>`.
 */
interface CollapsibleCardProps {
    /**
     * Optional footer strip displayed beneath the header while collapsed.
     */
    collapsedFooter?: React.ReactNode;

    /**
     * Whether the card starts expanded when uncontrolled. Defaults to `false`.
     */
    defaultExpanded?: boolean;

    /**
     * Whether to render a hairline `<Divider />` above the expanded body. Defaults to `true`.
     */
    divider?: boolean;

    /**
     * Controlled expanded state. When omitted, the card manages its own expansion state.
     */
    expanded?: boolean;

    /**
     * Optional leading element (such as an `<IconBadge>`) rendered beside `title`.
     */
    leading?: React.ReactNode;

    /**
     * Callback invoked with the next expanded state when the header is activated.
     */
    onExpandedChange?: (expanded: boolean) => void;

    /**
     * Optional single-line secondary summary rendered beneath `title`.
     */
    subtitle?: React.ReactNode;

    /**
     * Tonal surface preset for the card container. Defaults to `'card'`.
     */
    surface?: CollapsibleCardSurface;

    /**
     * Primary heading of the collapsible card.
     */
    title: React.ReactNode;

    /**
     * Optional trailing element (such as a `<Badge>` or `<TeamChip>`) before the chevron.
     */
    trailing?: React.ReactNode;

    /**
     * Whether to unmount collapsed drawer content after exit animation. Defaults to `false`.
     */
    unmountOnExit?: boolean;
}

/**
 * Reusable Material Design 3 collapsible card with tonal surface presets, optional leading/trailing
 * slots, optional collapsed footer strip, and smooth chevron rotation.
 */
export function CollapsibleCard(props: React.PropsWithChildren<CollapsibleCardProps>) {
    const {
        children,
        collapsedFooter,
        defaultExpanded = false,
        divider = true,
        expanded: controlledExpanded,
        leading,
        onExpandedChange,
        subtitle,
        surface = 'card',
        title,
        trailing,
        unmountOnExit = false,
    } = props;

    const [ internalExpanded, setInternalExpanded ] = useState(defaultExpanded);
    const expanded = controlledExpanded ?? internalExpanded;
    const drawerId = useId();

    const handleToggle = () => {
        const next = !expanded;
        if (controlledExpanded === undefined)
            setInternalExpanded(next);

        onExpandedChange?.(next);
    };

    return (
        <CardRoot cardSurface={surface}>
            <ToggleRow
                aria-controls={expanded ? drawerId : undefined}
                aria-expanded={expanded}
                onClick={handleToggle}>
                {leading}
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Typography color="textPrimary" noWrap variant="subtitle2">
                        {title}
                    </Typography>
                    { !!subtitle &&
                        <Typography color="textSecondary" noWrap variant="body2">
                            {subtitle}
                        </Typography> }
                </Box>
                {trailing}
                <ExpandChevron expanded={expanded} fontSize="small" />
            </ToggleRow>

            { !!collapsedFooter &&
                <Collapse in={!expanded} timeout={kCollapseTimeoutMs}>
                    <Divider />
                    <ToggleRow onClick={handleToggle} sx={{ px: 1.5, py: 1 }}>
                        {collapsedFooter}
                    </ToggleRow>
                </Collapse> }

            <Collapse
                id={drawerId}
                in={expanded}
                mountOnEnter
                timeout={kCollapseTimeoutMs}
                unmountOnExit={unmountOnExit}>
                { divider && <Divider /> }
                {children}
            </Collapse>
        </CardRoot>
    );
}

const CardRoot = styled(Card, {
    shouldForwardProp: prop => prop !== 'cardSurface',
})<{ cardSurface: CollapsibleCardSurface }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        overflow: 'hidden',
        variants: [
            {
                props: { cardSurface: 'error' },
                style: {
                    backgroundColor: palette.m3.errorCard,
                },
            },
            {
                props: { cardSurface: 'muted' },
                style: {
                    backgroundColor: mutedRowSurface(theme),
                },
            },
            {
                props: { cardSurface: 'segmented' },
                style: {
                    borderRadius: kSegmentedRowBorderRadiusPx,
                },
            },
        ],
    };
});

const ToggleRow = styled(ButtonBase)(({ theme }) => ({
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1.25, 1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',

    '&:hover': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
    },
}));
