// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { color, rgb, type RGBColor } from 'd3-color';

/**
 * Type definition for a function that, given `t` (0-1), calculates the given colour on the scale.
 */
export type ColourInterpolator = (t: number) => string;

function basis(t1: number, v0: number, v1: number, v2: number, v3: number): number {
    const t2 = t1 * t1;
    const t3 = t2 * t1;
    return ((1 - 3 * t1 + 3 * t2 - t3) * v0
        + (4 - 6 * t2 + 3 * t3) * v1
        + (1 + 3 * t1 + 3 * t2 - 3 * t3) * v2
        + t3 * v3) / 6;
}

function interpolateBasis(values: number[]): (t: number) => number {
    const n = values.length - 1;
    return (t: number) => {
        const clampedT = t <= 0 ? 0 : t >= 1 ? 1 : t;
        const i = clampedT === 1 ? n - 1 : Math.floor(clampedT * n);
        const v1 = values[i];
        const v2 = values[i + 1];
        const v0 = i > 0 ? values[i - 1] : 2 * v1 - v2;
        const v3 = i < n - 1 ? values[i + 2] : 2 * v2 - v1;
        return basis((clampedT - i / n) * n, v0, v1, v2, v3);
    };
}

function interpolateRgbBasis(colours: RGBColor[]): ColourInterpolator {
    const r = interpolateBasis(colours.map(c => c.r));
    const g = interpolateBasis(colours.map(c => c.g));
    const b = interpolateBasis(colours.map(c => c.b));
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

    return (t: number) => `rgb(${clamp(r(t))}, ${clamp(g(t))}, ${clamp(b(t))})`;
}

/**
 * Creates a new colour interpolator for the given `range` colours, which must be one or more
 * colours separated by a comma.
 */
export function createColourInterpolator(range: string): ColourInterpolator {
    const colours: RGBColor[] = [];
    for (const colour of range.split(',')) {
        const parsed = color(colour);
        if (parsed)
            colours.push(rgb(parsed));
    }

    switch (colours.length) {
        case 0:
            return interpolateRgbBasis([ rgb('#f5f5f5'), rgb('#424242') ]);  // grey
        case 1:
            return () => colours[0].formatRgb();
        default:
            return interpolateRgbBasis(colours);
    }
}
