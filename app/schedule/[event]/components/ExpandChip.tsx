// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Chip from '@mui/material/Chip';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Tonal pill `<Chip>` used to expand or collapse truncated descriptions, shift windows, and
 * volunteer lists across the schedule portal.
 */
export const ExpandChip = styled(Chip)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    return {
        backgroundColor: mixColor(palette.primary.main, 14),
        color: palette.primary.main,
        height: 24,
        paddingLeft: theme.spacing(0.625),
        paddingRight: theme.spacing(0.625),
        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 22),
        },
    };
});
