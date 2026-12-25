// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ButtonBase from '@mui/material/ButtonBase';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

/**
 * Selectable tonal tile primitive built on MUI `<ButtonBase>`, shared by backup-slot and
 * shift-swap candidate pickers inside dialogs.
 */
export const SelectableTile = styled(ButtonBase, {
    shouldForwardProp: prop => prop !== 'selected',
})<{ selected: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'stretch',
        backgroundColor: palette.m3.sheet,
        borderRadius: kIconBadgeSmBorderRadiusPx,
        color: palette.text.primary,
        display: 'flex',
        flexDirection: 'column',
        gap: theme.spacing(0.5),
        minWidth: 0,
        padding: theme.spacing(1.125, 1.5),
        textAlign: 'left',
        transition: theme.transitions.create([ 'background-color', 'box-shadow', 'color' ], {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',
        '&:disabled': {
            cursor: 'not-allowed',
            opacity: 0.55,
        },
        '&:hover': {
            backgroundColor: mixColor(palette.text.primary, 6, palette.m3.sheet),
        },
        '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
        },
        variants: [
            {
                props: { selected: true },
                style: {
                    backgroundColor: palette.secondary.main,
                    boxShadow: `inset 0 0 0 1.5px ${palette.primary.main}`,
                    color: palette.secondary.contrastText,
                    '&:hover': {
                        backgroundColor: palette.secondary.main,
                    },
                },
            },
        ],
    };
});
