// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Theme } from '@mui/material/styles';

/**
 * Shared reduced-motion rule disabling CSS transitions.
 */
export const kReducedMotionNone = {
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
} as const;

/**
 * Builds a `shouldForwardProp` predicate that filters out the given custom style prop names.
 */
export function omitProps(...names: PropertyKey[]): (prop: PropertyKey) => boolean {
    const blocked = new Set(names);
    return prop => !blocked.has(prop);
}

/**
 * Builds a CSS `color-mix(in srgb, ...)` expression mixing `percent`% of `color` into `base`.
 */
export function mixColor(color: string, percent: number, base = 'transparent'): string {
    return `color-mix(in srgb, ${color} ${percent}%, ${base})`;
}

/**
 * Returns the recessed surface colour for past schedule rows and muted list containers.
 */
export function mutedRowSurface(theme: Theme): string {
    const palette = (theme.vars || theme).palette;
    return mixColor(palette.text.primary, 4.5, palette.m3.sheet);
}

/**
 * Returns the elevated hover surface colour for standalone paper cards and segmented list rows.
 */
export function cardHoverSurface(theme: Theme): string {
    const palette = (theme.vars || theme).palette;
    return mixColor(palette.background.paper, 94, palette.text.primary);
}

/**
 * Returns light and dark elevation shadows for floating M3 Expressive navigation and refresh pills.
 */
export function floatingPillShadow(theme: Theme, variant: 'indicator' | 'nav') {
    const palette = (theme.vars || theme).palette;
    const [ offsetY, lightBlur, lightPct, darkBlur, darkBorderPct ] = variant === 'nav'
        ? [ 6, 20, 14, 20, 7 ]
        : [ 4, 14, 18, 16, 8 ];

    return {
        boxShadow:
            `0 ${offsetY}px ${lightBlur}px ${mixColor(palette.text.primary, lightPct)}, ` +
            `inset 0 0 0 1px ${mixColor(palette.common.black, 5)}`,
        ...theme.applyStyles('dark', {
            boxShadow:
                `0 ${offsetY}px ${darkBlur}px ${mixColor(palette.common.black, 48)}, ` +
                `inset 0 0 0 1px ${mixColor(palette.common.white, darkBorderPct)}`,
        }),
    };
}
