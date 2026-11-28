// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

import { kPillBorderRadius } from '../Constants';

/**
 * Props accepted by the `<PillBadge>` component.
 */
interface PillBadgeProps {
    label: React.ReactNode;
    title: string;
}

/**
 * Rounded tonal pill wrapped in a MUI `<Tooltip>` for inline counters.
 */
export function PillBadge(props: PillBadgeProps) {
    const { label, title } = props;

    return (
        <Tooltip title={title}>
            <PillRoot aria-label={title}>
                {label}
            </PillRoot>
        </Tooltip>
    );
}

const PillRoot = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.secondary.main,
        borderRadius: kPillBorderRadius,
        color: palette.secondary.contrastText,
        display: 'inline-flex',
        flexShrink: 0,
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        height: 22,
        justifyContent: 'center',
        lineHeight: theme.typography.caption.lineHeight,
        minWidth: 22,
        paddingLeft: theme.spacing(0.75),
        paddingRight: theme.spacing(0.75),
    };
});
