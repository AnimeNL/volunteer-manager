// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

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

    return (
        <Tooltip title={title}>
            <PillBadgeRoot
                aria-label={title}
                component="span"
                hasIcon={!!icon}
                pillColor={color}
                pillSize={size}
                role="status"
                variant="caption">
                {icon}
                {label}
            </PillBadgeRoot>
        </Tooltip>
    );
}

const PillBadgeRoot = styled(Typography, {
    shouldForwardProp: prop =>
        prop !== 'hasIcon' && prop !== 'pillColor' && prop !== 'pillSize',
})<{ hasIcon: boolean; pillColor: 'primary' | 'secondary'; pillSize: 'small' | 'medium' }>(
    ({ theme }) => {
        const palette = (theme.vars || theme).palette;

        return {
            alignItems: 'center',
            backgroundColor: palette.secondary.main,
            borderRadius: kPillBorderRadius,
            color: palette.secondary.contrastText,
            display: 'inline-flex',
            flexShrink: 0,
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 600,
            height: 22,
            justifyContent: 'center',
            lineHeight: 1,
            minWidth: 22,
            paddingLeft: theme.spacing(0.75),
            paddingRight: theme.spacing(0.75),
            variants: [
                {
                    props: { pillColor: 'primary' },
                    style: {
                        backgroundColor: palette.primary.main,
                        color: palette.primary.contrastText,
                        fontWeight: 700,
                    },
                },
                {
                    props: { pillSize: 'small' },
                    style: {
                        height: 19,
                        minWidth: 20,
                        paddingLeft: theme.spacing(0.625),
                        paddingRight: theme.spacing(0.625),
                    },
                },
                {
                    props: { hasIcon: true },
                    style: {
                        gap: theme.spacing(0.375),
                        paddingLeft: theme.spacing(0.625),
                    },
                },
                {
                    props: { hasIcon: true, pillSize: 'small' },
                    style: {
                        paddingLeft: theme.spacing(0.5),
                    },
                },
            ],
        };
    }) as typeof Typography & React.ComponentType<{
        hasIcon: boolean;
        pillColor: 'primary' | 'secondary';
        pillSize: 'small' | 'medium';
    }>;
