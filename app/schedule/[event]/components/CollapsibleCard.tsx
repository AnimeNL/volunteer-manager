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
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';

import { kCollapseTimeoutMs } from '../Constants';

/**
 * Surface tone presets supported by `<CollapsibleCard>`.
 */
type CollapsibleCardSurface = 'card' | 'error' | 'muted';

/**
 * Props accepted by `<CollapsibleCard>`.
 */
interface CollapsibleCardProps {
    /**
     * Optional footer strip displayed beneath the header while collapsed.
     */
    collapsedFooter?: React.ReactNode;

    /**
     * Whether the card starts expanded. Defaults to `false`.
     */
    defaultExpanded?: boolean;

    /**
     * Optional leading element (such as an `<IconBadge>`) rendered beside `title`.
     */
    leading?: React.ReactNode;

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
        leading,
        subtitle,
        surface = 'card',
        title,
        trailing,
    } = props;

    const [ expanded, setExpanded ] = useState(defaultExpanded);
    const drawerId = useId();

    const handleToggle = () => setExpanded(current => !current);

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

            <Collapse id={drawerId} in={expanded} mountOnEnter timeout={kCollapseTimeoutMs}>
                <Divider />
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
                    backgroundColor: mixColor(palette.error.main, 16, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.error.main, 22, palette.m3.sheet),
                    }),
                },
            },
            {
                props: { cardSurface: 'muted' },
                style: {
                    backgroundColor: mutedRowSurface(theme),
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
