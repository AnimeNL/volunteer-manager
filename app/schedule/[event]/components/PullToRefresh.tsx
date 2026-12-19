// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { styled } from '@mui/material/styles';

import { floatingPillShadow } from '../lib/scheduleStyles';
import { usePullToRefresh } from './usePullToRefresh';

import { kPillBorderRadius } from '../Constants';

/**
 * Material Design 3 pull-to-refresh gesture handler and floating circular progress indicator for
 * the mobile `<Page>` scroll sheet. Attaches to its parent scroll container and performs a soft
 * `router.refresh()` when pulled past the activation threshold at `scrollTop === 0`.
 */
export function PullToRefresh() {
    const {
        active,
        armed,
        dialRef,
        dragging,
        indicatorRef,
        refreshing,
    } = usePullToRefresh();

    return (
        <IndicatorHost
            active={active}
            aria-hidden={!active}
            aria-label={refreshing ? 'Refreshing schedule' : undefined}
            dragging={dragging}
            ref={indicatorRef}
            refreshing={refreshing}
            role={refreshing ? 'status' : undefined}>
            { refreshing && <CircularProgress color="primary" size={20} thickness={4.5} /> }
            { !refreshing &&
                <Box component="span" ref={dialRef} sx={{ display: 'inline-flex' }}>
                    <CircularProgress
                        size={20}
                        sx={{ color: armed ? 'primary.main' : 'text.secondary' }}
                        thickness={4.5}
                        value={armed ? 88 : 60}
                        variant="determinate" />
                </Box> }
        </IndicatorHost>
    );
}

/**
 * Elevated M3 Expressive circular indicator pill anchored at the top centre of the mobile sheet.
 */
const IndicatorHost = styled(Box, {
    shouldForwardProp: prop => prop !== 'active' && prop !== 'dragging' && prop !== 'refreshing',
})<{ active: boolean; dragging: boolean; refreshing: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.m3.floatingNav,
        borderRadius: kPillBorderRadius,
        display: 'flex',
        height: 40,
        justifyContent: 'center',
        left: '50%',
        opacity: 'var(--ptr-opacity, 0)',
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        transform: 'translate(-50%, var(--ptr-translate-y, -44px)) scale(0.75)',
        transition: theme.transitions.create([ 'opacity', 'transform' ], {
            duration: theme.transitions.duration.short,
        }),
        width: 40,
        willChange: 'transform, opacity',
        zIndex: theme.zIndex.appBar,
        ...floatingPillShadow(theme, 'indicator'),

        [theme.breakpoints.up('md')]: {
            display: 'none',
        },

        variants: [
            {
                props: { active: true },
                style: {
                    transform: 'translate(-50%, var(--ptr-translate-y, -44px)) scale(1)',
                },
            },
            {
                props: { refreshing: true },
                style: {
                    opacity: 1,
                    transform: 'translate(-50%, 12px) scale(1)',
                },
            },
            {
                props: { dragging: true },
                style: {
                    transition: 'none',
                },
            },
        ],
    };
});
