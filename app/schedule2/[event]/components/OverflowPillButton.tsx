// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Compact M3 tonal pill button for inline overflow and list-expansion toggles.
 */
export const OverflowPillButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.primary.main, 14),
        borderRadius: kPillBorderRadius,
        color: palette.primary.main,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        lineHeight: theme.typography.caption.lineHeight,
        padding: theme.spacing(0.375, 1.25),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),

        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 22),
        },
    };
});
