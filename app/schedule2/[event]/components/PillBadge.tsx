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
    color?: 'primary' | 'secondary';
    icon?: React.ReactNode;
    label: React.ReactNode;
    size?: 'small' | 'medium';
    title: string;
}

/**
 * Rounded tonal pill wrapped in a MUI `<Tooltip>` for inline counters. Kept as a Client Component
 * so `<Tooltip>` clones its direct child on the client side of the RSC boundary.
 */
export function PillBadge(props: PillBadgeProps) {
    const { color = 'secondary', icon, label, size = 'medium', title } = props;

    const isPrimary = color === 'primary';
    const isSmall = size === 'small';

    return (
        <Tooltip title={title}>
            <Typography
                aria-label={title}
                component="span"
                role="status"
                sx={{
                    alignItems: 'center',
                    bgcolor: isPrimary ? 'primary.main' : 'secondary.main',
                    borderRadius: kPillBorderRadius,
                    color: isPrimary ? 'primary.contrastText' : 'secondary.contrastText',
                    display: 'inline-flex',
                    flexShrink: 0,
                    fontVariantNumeric: 'tabular-nums',
                    fontWeight: isPrimary ? 700 : 600,
                    gap: icon ? 0.375 : undefined,
                    height: isSmall ? 19 : 22,
                    justifyContent: 'center',
                    lineHeight: 1,
                    minWidth: isSmall ? 20 : 22,
                    pl: icon ? (isSmall ? 0.5 : 0.625) : (isSmall ? 0.625 : 0.75),
                    pr: isSmall ? 0.625 : 0.75,
                }}
                variant="caption">
                {icon}
                {label}
            </Typography>
        </Tooltip>
    );
}
