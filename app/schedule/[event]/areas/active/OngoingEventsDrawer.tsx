// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ExpandChevron } from '../../components/ScheduleRowPrimitives';
import { mixColor, mutedRowSurface } from '../../lib/scheduleStyles';

import { kCollapseTimeoutMs } from '../../Constants';

/**
 * Props accepted by the `<OngoingEventsDrawer>` component.
 */
interface OngoingEventsDrawerProps {
    /**
     * Whether the drawer should start expanded (e.g. when no shorter main events are active).
     */
    defaultExpanded?: boolean;

    /**
     * Optional muted preview line rendered beneath the drawer title when collapsed.
     */
    subtitle?: string;

    /**
     * Primary label summarizing the number of ongoing and all-day spaces.
     */
    title: string;
}

/**
 * Collapsible M3 card tucking ongoing and all-day spaces behind an expandable summary header.
 */
export function OngoingEventsDrawer(props: React.PropsWithChildren<OngoingEventsDrawerProps>) {
    const { children, defaultExpanded = false, subtitle, title } = props;
    const [ expanded, setExpanded ] = useState(defaultExpanded);
    const drawerId = useId();

    return (
        <DrawerRoot>
            <DrawerButton
                aria-controls={expanded ? drawerId : undefined}
                aria-expanded={expanded}
                onClick={() => setExpanded(prev => !prev)}>
                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    <Typography color="textPrimary" noWrap variant="subtitle2">
                        {title}
                    </Typography>
                    { !!subtitle &&
                        <Typography
                            color="textSecondary"
                            noWrap
                            sx={{ lineHeight: 1.35 }}
                            variant="body2">
                            {subtitle}
                        </Typography> }
                </Box>
                <ExpandChevron expanded={expanded} fontSize="small" />
            </DrawerButton>
            <Collapse id={drawerId} in={expanded} mountOnEnter timeout={kCollapseTimeoutMs}>
                <DrawerContent>
                    {children}
                </DrawerContent>
            </Collapse>
        </DrawerRoot>
    );
}

const DrawerRoot = styled(Box)(({ theme }) => ({
    backgroundColor: mutedRowSurface(theme),
    borderRadius: theme.shape.borderRadius,
    overflow: 'hidden',
}));

const DrawerButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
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
            backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet),
        },
    };
});

const DrawerContent = styled(Box)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        '& > *': {
            borderTop: `1px solid ${mixColor(palette.divider, 65)}`,
        },
    };
});
