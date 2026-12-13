// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { styled } from '@mui/material/styles';

/**
 * Props accepted by the `<MapBackButton>` component.
 */
interface MapBackButtonProps {
    fallbackHref: string;
}

/**
 * Leading back navigation button for the `/map` route header, sized to match
 * `<IconBadge size="lg">`.
 */
export function MapBackButton(props: MapBackButtonProps) {
    const { fallbackHref } = props;
    const router = useRouter();

    const handleBack = useCallback(() => {
        if (window.history.length > 1)
            router.back();
        else
            router.push(fallbackHref);
    }, [ fallbackHref, router ]);

    return (
        <Tooltip title="Go back">
            <StyledBackButton aria-label="Go back" onClick={handleBack}>
                <ArrowBackIcon />
            </StyledBackButton>
        </Tooltip>
    );
}

const StyledBackButton = styled(IconButton)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: palette.secondary.main,
        borderRadius: theme.shape.borderRadius,
        color: palette.secondary.contrastText,
        flexShrink: 0,
        height: 46,
        width: 46,

        [theme.breakpoints.up('md')]: {
            borderRadius: theme.spacing(0.75),
        },

        '&:hover': {
            backgroundColor: palette.secondary.main,
            filter: 'brightness(0.95)',
        },

        ...theme.applyStyles('dark', {
            '&:hover': {
                filter: 'brightness(1.1)',
            },
        }),
    };
});
