// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<PillBadge>` component.
 */
interface PillBadgeProps {
    label: React.ReactNode;
    title: string;
}

/**
 * Rounded tonal pill wrapped in a MUI `<Tooltip>` for inline counters. Kept as a Client Component
 * so `<Tooltip>` clones its direct child on the client side of the RSC boundary.
 */
export function PillBadge(props: PillBadgeProps) {
    const { label, title } = props;

    return (
        <Tooltip title={title}>
            <Typography
                aria-label={title}
                component="span"
                role="status"
                sx={{
                    alignItems: 'center',
                    bgcolor: 'secondary.main',
                    borderRadius: kPillBorderRadius,
                    color: 'secondary.contrastText',
                    display: 'inline-flex',
                    flexShrink: 0,
                    fontWeight: 600,
                    height: 22,
                    justifyContent: 'center',
                    minWidth: 22,
                    px: 0.75,
                }}
                variant="caption">
                {label}
            </Typography>
        </Tooltip>
    );
}
