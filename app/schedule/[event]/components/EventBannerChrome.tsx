// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

/**
 * Gradient scrim overlaid on event banners to keep foreground titles readable.
 */
export const BannerScrim = styled(Box, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        inset: 0,
        pointerEvents: 'none',
        position: 'absolute',
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    background:
                        `linear-gradient(180deg, transparent 25%, ` +
                        `${mixColor(palette.common.black, 52)} 65%, ` +
                        `${mixColor(palette.common.black, 88)} 100%)`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    background:
                        `linear-gradient(180deg, transparent 45%, ` +
                        `${mixColor(palette.m3.sheet, 55)} 76%, ` +
                        `${palette.m3.sheet} 100%)`,
                },
            },
        ],
    };
});

/**
 * Banner heading text with surface-matched colour and subtle legibility shadow.
 */
export const BannerHeading = styled(Typography, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        letterSpacing: '-0.01em',
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    color: palette.common.white,
                    textShadow:
                        `0 1px 3px ${mixColor(palette.common.black, 85)}, ` +
                        `0 0 8px ${mixColor(palette.common.black, 45)}`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    color: palette.text.primary,
                    textShadow: `0 1px 6px ${palette.m3.sheet}`,
                },
            },
        ],
    };
});

/**
 * Banner subtitle text with surface-matched colour and subtle legibility shadow.
 */
export const BannerSubtitle = styled(Typography, {
    shouldForwardProp: prop => prop !== 'surface',
})<{ surface: 'sheet' | 'dark' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        variants: [
            {
                props: { surface: 'dark' },
                style: {
                    color: mixColor(palette.common.white, 82),
                    textShadow: `0 1px 3px ${mixColor(palette.common.black, 75)}`,
                },
            },
            {
                props: { surface: 'sheet' },
                style: {
                    color: palette.text.secondary,
                    textShadow: `0 1px 4px ${palette.m3.sheet}`,
                },
            },
        ],
    };
});

/**
 * Translucent frosted-glass icon button overlaid on the top-right corner of the event banner.
 */
const BannerActionButton = styled(IconButton, {
    shouldForwardProp: prop => prop !== 'tone',
})<{
    component?: React.ElementType;
    href?: string;
    tone: 'default' | 'emergency';
}>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backdropFilter: 'blur(8px)',
        color: palette.common.white,
        height: 36,
        width: 36,
        variants: [
            {
                props: { tone: 'default' },
                style: {
                    backgroundColor: mixColor(palette.common.black, 47),
                    '&:hover': {
                        backgroundColor: mixColor(palette.common.black, 60),
                    },
                },
            },
            {
                props: { tone: 'emergency' },
                style: {
                    backgroundColor: mixColor(palette.error.dark, 68),
                    '&:hover': {
                        backgroundColor: mixColor(palette.error.dark, 80),
                    },
                },
            },
        ],
    };
});

/**
 * Props accepted by the `<BannerActions>` component.
 */
interface BannerActionsProps {
    /**
     * Full `tel:` link opened by the emergency dialer button, when configured.
     */
    emergencyHref?: string;

    /**
     * In-app festival map route opened by the map button, when a map is uploaded.
     */
    mapHref?: string;
}

/**
 * Renders the top-right emergency dialer and festival map action buttons on the event banner.
 */
export function BannerActions(props: BannerActionsProps) {
    const { emergencyHref, mapHref } = props;

    return (
        <Stack direction="row" spacing={1} sx={{
            position: 'absolute',
            right: 10,
            top: 10,
            zIndex: 1,
        }}>
            { !!emergencyHref &&
                <Tooltip title="Emergency phone">
                    <BannerActionButton
                        aria-label="Call emergency number"
                        component="a"
                        href={emergencyHref}
                        size="small"
                        tone="emergency">
                        <PhoneInTalkIcon fontSize="small" />
                    </BannerActionButton>
                </Tooltip> }
            { !!mapHref &&
                <Tooltip title="Festival map">
                    <BannerActionButton
                        aria-label="Open festival map"
                        component={Link}
                        href={mapHref}
                        size="small"
                        tone="default">
                        <MapOutlinedIcon fontSize="small" />
                    </BannerActionButton>
                </Tooltip> }
        </Stack>
    );
}
