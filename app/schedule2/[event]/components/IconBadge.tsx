// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Avatar from '@mui/material/Avatar';
import { styled } from '@mui/material/styles';

import { mixColor } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

/**
 * Supported dimensions and corner treatments for `<IconBadge>`.
 */
type IconBadgeSize = 'sm' | 'lg' | 'xl';

/**
 * Supported colour treatments for `<IconBadge>`.
 */
export type IconBadgeTone = 'error' | 'info' | 'muted' | 'secondary' | 'warning';

/**
 * Optional light/dark hex colour pair used to tint `<IconBadge>` to a team's identity.
 */
interface IconBadgeCustomColor {
    dark: string;
    light: string;
}

/**
 * Explicit background and foreground colours for badges already tinted by a parent surface token.
 */
interface IconBadgeSurface {
    background: string;
    color: string;
}

/**
 * Props accepted by the `<IconBadge>` component.
 */
interface IconBadgeProps {
    /**
     * Optional light/dark colour override (e.g. a team's identity colour). Takes precedence over
     * `tone` when provided.
     */
    customColor?: IconBadgeCustomColor;

    /**
     * Size preset controlling dimensions and border radius.
     */
    size: IconBadgeSize;

    /**
     * Explicit background/foreground override taking precedence over `tone` and `customColor`.
     */
    surface?: IconBadgeSurface;

    /**
     * Tonal surface and icon colour preset. Defaults to `'secondary'`.
     */
    tone?: IconBadgeTone;
}

/**
 * Shared tonal icon badge built on MUI `<Avatar>` for headers, category tiles, vendor rows, and
 * empty/blocked states.
 */
export function IconBadge(props: React.PropsWithChildren<IconBadgeProps>) {
    const { children, customColor, size, surface, tone = 'secondary' } = props;

    return (
        <StyledIconBadge
            aria-hidden="true"
            badgeSize={size}
            customColor={surface ? undefined : customColor}
            surface={surface}
            tone={surface || customColor ? undefined : tone}
            variant={size === 'xl' ? 'circular' : 'rounded'}>
            {children}
        </StyledIconBadge>
    );
}

const StyledIconBadge = styled(Avatar, {
    shouldForwardProp: prop =>
        prop !== 'badgeSize' && prop !== 'customColor' && prop !== 'surface' && prop !== 'tone',
})<{
    badgeSize: IconBadgeSize;
    customColor?: IconBadgeCustomColor;
    surface?: IconBadgeSurface;
    tone?: IconBadgeTone;
}>(({ customColor, surface, theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        flexShrink: 0,
        variants: [
            {
                props: { badgeSize: 'sm' },
                style: { borderRadius: kIconBadgeSmBorderRadiusPx, height: 32, width: 32 },
            },
            {
                props: { badgeSize: 'lg' },
                style: {
                    borderRadius: theme.shape.borderRadius,
                    height: 46,
                    width: 46,
                    [theme.breakpoints.up('md')]: {
                        borderRadius: theme.spacing(0.75),
                    },
                },
            },
            {
                props: { badgeSize: 'xl' },
                style: { height: 64, width: 64 },
            },
            {
                props: { tone: 'secondary' },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                },
            },
            {
                props: { tone: 'error' },
                style: {
                    backgroundColor: mixColor(palette.error.main, 14),
                    color: palette.error.main,
                },
            },
            {
                props: { tone: 'info' },
                style: {
                    backgroundColor: mixColor(palette.info.main, 14),
                    color: palette.info.main,
                },
            },
            {
                props: { tone: 'muted' },
                style: {
                    backgroundColor: palette.action.hover,
                    color: palette.text.disabled,
                },
            },
            {
                props: { tone: 'warning' },
                style: {
                    backgroundColor: mixColor(palette.warning.main, 16),
                    color: palette.warning.main,
                },
            },
        ],
        ...(customColor ? {
            backgroundColor: mixColor(customColor.light, 14),
            color: customColor.light,
            ...theme.applyStyles('dark', {
                backgroundColor: mixColor(customColor.dark, 16),
                color: customColor.dark,
            }),
        } : undefined),
        ...(surface ? {
            backgroundColor: surface.background,
            color: surface.color,
        } : undefined),
    };
});
