// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Theme } from '@mui/material/styles';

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
    const offsetY = variant === 'nav' ? 6 : 4;
    const lightBlur = variant === 'nav' ? '20px' : '14px';
    const lightPercent = variant === 'nav' ? 14 : 18;
    const darkBlur = variant === 'nav' ? '20px' : '16px';
    const darkBorderPercent = variant === 'nav' ? 7 : 8;

    return {
        boxShadow:
            `0 ${offsetY}px ${lightBlur} ${mixColor(palette.text.primary, lightPercent)}, ` +
            `inset 0 0 0 1px ${mixColor(palette.common.black, 5)}`,
        ...theme.applyStyles('dark', {
            boxShadow:
                `0 ${offsetY}px ${darkBlur} ${mixColor(palette.common.black, 48)}, ` +
                `inset 0 0 0 1px ${mixColor(palette.common.white, darkBorderPercent)}`,
        }),
    };
}
