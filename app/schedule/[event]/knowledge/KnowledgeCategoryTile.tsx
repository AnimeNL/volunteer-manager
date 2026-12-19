// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { styled } from '@mui/material/styles';

import { InteractiveSurface } from '../components/InteractiveSurface';

/**
 * Interactive category tile surface owning hover transitions for its corner watermark and arrow.
 */
export const KnowledgeCategoryTile = styled(InteractiveSurface)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const easing = theme.transitions.easing.easeOut;

    return {
        alignItems: 'stretch',
        height: '100%',
        padding: theme.spacing(1.5),
        position: 'relative',

        '& [data-watermark]': {
            bottom: -12,
            color: palette.secondary.contrastText,
            display: 'flex',
            fontSize: '4rem',
            opacity: 0.055,
            pointerEvents: 'none',
            position: 'absolute',
            right: -8,
            transform: 'rotate(-10deg)',
            transition: theme.transitions.create([ 'opacity', 'transform' ], {
                duration: theme.transitions.duration.standard,
                easing,
            }),
        },
        '& [data-arrow]': {
            color: palette.primary.main,
            flexShrink: 0,
            opacity: 0.55,
            transition: theme.transitions.create([ 'opacity', 'transform' ], {
                duration: theme.transitions.duration.shorter,
                easing,
            }),
        },
        '&:hover [data-watermark]': { opacity: 0.11, transform: 'rotate(-3deg) scale(1.08)' },
        '&:hover [data-arrow]': { opacity: 1, transform: 'translateX(3px)' },
        '@media (prefers-reduced-motion: reduce)': {
            '&:hover [data-watermark]': { transform: 'rotate(-10deg)' },
            '&:hover [data-arrow]': { transform: 'none' },
        },
    };
});
