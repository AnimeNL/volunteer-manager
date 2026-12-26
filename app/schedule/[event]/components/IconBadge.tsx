// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Avatar from '@mui/material/Avatar';
import { styled } from '@mui/material/styles';

import { mixColor, omitProps } from '../lib/scheduleStyles';

import { kIconBadgeSmBorderRadiusPx } from '../Constants';

type IconBadgeSize = 'sm' | 'lg' | 'xl';

/** Supported colour treatments for `<IconBadge>`. */
export type IconBadgeTone = 'error' | 'info' | 'muted' | 'secondary' | 'warning';

/** Props accepted by the `<IconBadge>` component. */
interface IconBadgeProps {
    customColor?: { dark: string; light: string };
    size: IconBadgeSize;
    surface?: { background: string; color: string };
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
    shouldForwardProp: omitProps('badgeSize', 'customColor', 'surface', 'tone'),
})<{
    badgeSize: IconBadgeSize;
    customColor?: { dark: string; light: string };
    surface?: { background: string; color: string };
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
                style: { borderRadius: theme.shape.borderRadius, height: 46, width: 46 },
            },
            { props: { badgeSize: 'xl' }, style: { height: 64, width: 64 } },
            {
                props: { tone: 'secondary' },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                },
            },
            {
                props: { tone: 'muted' },
                style: { backgroundColor: palette.action.hover, color: palette.text.disabled },
            },
            ...([ 'error', 'info', 'warning' ] as const).map(tone => ({
                props: { tone },
                style: {
                    backgroundColor: mixColor(palette[tone].main, tone === 'warning' ? 16 : 14),
                    color: palette[tone].main,
                },
            })),
        ],
        ...(customColor && {
            backgroundColor: mixColor(customColor.light, 14),
            color: customColor.light,
            ...theme.applyStyles('dark', {
                backgroundColor: mixColor(customColor.dark, 16),
                color: customColor.dark,
            }),
        }),
        ...(surface && { backgroundColor: surface.background, color: surface.color }),
    };
});
