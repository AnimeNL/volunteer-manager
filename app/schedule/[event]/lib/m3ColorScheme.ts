// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { hcl } from 'd3-color';

import { kDefaultThemeColor } from '../Constants';

/**
 * Regular expression validating a 6-digit RGB hex colour string.
 */
const kHexColorRegex = /^#[0-9a-fA-F]{6}$/;

/**
 * Validates `configured` as a 6-digit RGB hex colour, falling back to `kDefaultThemeColor`.
 */
export function resolveThemeColor(configured?: string): string {
    return configured && kHexColorRegex.test(configured) ? configured : kDefaultThemeColor;
}

/**
 * Tonal surface and foreground tokens for an analogous overview action tile.
 */
interface M3ActionTileTone {
    background: string;
    icon: string;
    iconBackground: string;
    text: string;
}

/**
 * Material Design 3 tonal surface and container tokens derived from a single seed colour.
 */
export interface M3TonalPalette {
    shell: string;
    sheet: string;
    dock: string;
    dockActive: string;
    card: string;
    floatingNav: string;
    primary: string;
    onPrimary: string;
    secondaryContainer: string;
    onSecondaryContainer: string;
    onSurface: string;
    onSurfaceVariant: string;
    treeLine: string;
    outlineVariant: string;
    ambientGlow: string;
    ambientGlowSoft: string;
    /** Tonal palettes distributed evenly around HCL hue space for overview action tiles. */
    tileAccentA: M3ActionTileTone;
    tileAccentB: M3ActionTileTone;
    tileAccentC: M3ActionTileTone;
    tileAccentD: M3ActionTileTone;
    tileAccentE: M3ActionTileTone;
    tileAccentF: M3ActionTileTone;
}

/**
 * Complete light and dark Material Design 3 palettes computed from one seed colour.
 */
export interface M3ColorScheme {
    dark: M3TonalPalette;
    light: M3TonalPalette;
}

/**
 * Converts an HCL triplet (perceptual Hue, Chroma, Luminance) into a clamped 6-digit RGB hex string.
 */
function hclToHex(hue: number, chroma: number, luminance: number): string {
    return hcl(hue, chroma, luminance).rgb().clamp().formatHex();
}

/**
 * Converts an HCL triplet and opacity into a clamped CSS `rgba(...)` colour string.
 */
function hclToRgba(hue: number, chroma: number, luminance: number, alpha: number): string {
    const rgb = hcl(hue, chroma, luminance).rgb().clamp();
    return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha})`;
}

/**
 * Computes a light or dark tonal action tile palette by rotating the seed `hue` in HCL space.
 * Passing `calm: true` lowers chroma and softens surface luminance for secondary resource tiles.
 */
function computeTileTone(
    hue: number, chroma: number, dark: boolean, calm = false): M3ActionTileTone
{
    const effectiveChroma = calm ? chroma * 0.6 : chroma;
    if (dark) {
        return {
            background: hclToHex(hue, effectiveChroma * 0.9, calm ? 21 : 27),
            icon: hclToHex(hue, effectiveChroma * 1.1, calm ? 82 : 86),
            iconBackground: hclToHex(hue, effectiveChroma * 1.05, calm ? 29 : 36),
            text: hclToHex(hue, effectiveChroma * 0.7, calm ? 88 : 92),
        };
    }

    return {
        background: hclToHex(hue, effectiveChroma * 0.95, calm ? 90 : 86),
        icon: hclToHex(hue, effectiveChroma * 1.3, 32),
        iconBackground: hclToHex(hue, effectiveChroma * 1.15, calm ? 83 : 77),
        text: hclToHex(hue, effectiveChroma * 1.0, 20),
    };
}

let kLastSeedColor: string | undefined;
let kLastScheme: M3ColorScheme | undefined;

/**
 * Computes cohesive Light and Dark Material Design 3 tonal palettes from a single hex seed colour
 * (for example `#689f38`). Uses perceptual HCL space to generate tinted neutrals, secondary
 * navigation pills, and expressive primary containers without external colour-utility bloat.
 */
export function computeM3ColorScheme(seedColor: string): M3ColorScheme {
    if (kLastSeedColor === seedColor && kLastScheme)
        return kLastScheme;

    const parsed = hcl(seedColor);
    const isAchromatic = !Number.isFinite(parsed.h) || !Number.isFinite(parsed.c) || parsed.c < 2;

    const hue = isAchromatic ? 0 : parsed.h;
    const baseChroma = isAchromatic ? 0 : parsed.c;

    // Tonal chroma tiers modelled on Material Design 3's Neutral / Neutral-Variant / Secondary /
    // Primary key roles:
    const neutralChroma = isAchromatic ? 0 : Math.min(baseChroma * 0.14, 7);
    const neutralVariantChroma = isAchromatic ? 0 : Math.min(baseChroma * 0.22, 11);
    const secondaryChroma = isAchromatic ? 0 : Math.min(baseChroma * 0.38, 22);
    const primaryChroma = isAchromatic ? 0 : Math.min(Math.max(baseChroma * 0.9, 36), 60);
    const tileChroma = isAchromatic ? 0 : Math.min(Math.max(baseChroma * 0.65, 30), 42);

    const computeTileAccents = (dark: boolean) => ({
        tileAccentA: computeTileTone(hue + 10, tileChroma, dark, /* calm= */ true),
        tileAccentB: computeTileTone(hue - 115, tileChroma, dark),
        tileAccentC: computeTileTone(hue + 108, tileChroma, dark),
        tileAccentD: computeTileTone(hue + 165, tileChroma, dark),
        tileAccentE: computeTileTone(hue - 75, tileChroma, dark, /* calm= */ true),
        tileAccentF: computeTileTone(hue - 50, tileChroma, dark),
    });

    const dark: M3TonalPalette = {
        shell: hclToHex(hue, neutralChroma, 12.5),
        sheet: hclToHex(hue, neutralChroma, 7),
        dock: hclToHex(hue, neutralChroma * 1.15, 24),
        dockActive: hclToHex(hue, neutralChroma * 1.15, 28),
        card: hclToHex(hue, neutralChroma, 17),
        floatingNav: hclToHex(hue, neutralChroma, 16.5),
        primary: hclToHex(hue, primaryChroma * 0.74, 72),
        onPrimary: hclToHex(hue, primaryChroma * 0.65, 16),
        secondaryContainer: hclToHex(hue, secondaryChroma * 1.05, 32),
        onSecondaryContainer: hclToHex(hue, secondaryChroma * 0.85, 90),
        onSurface: hclToHex(hue, neutralChroma * 0.7, 91),
        onSurfaceVariant: hclToHex(hue, neutralVariantChroma, 71),
        treeLine: hclToHex(hue, secondaryChroma * 0.85, 38),
        outlineVariant: hclToHex(hue, neutralVariantChroma, 28),
        ambientGlow: hclToRgba(hue, secondaryChroma * 0.85, 48, 0.2),
        ambientGlowSoft: hclToRgba(hue, secondaryChroma * 0.65, 34, 0.08),
        ...computeTileAccents(/* dark= */ true),
    };

    const light: M3TonalPalette = {
        shell: hclToHex(hue, neutralChroma * 1.15, 95.5),
        sheet: '#ffffff',
        dock: '#ffffff',
        dockActive: '#ffffff',
        card: hclToHex(hue, neutralChroma * 1.15, 95.5),
        floatingNav: hclToHex(hue, neutralChroma * 1.25, 93),
        primary: hclToHex(hue, primaryChroma * 0.85, 42),
        onPrimary: '#ffffff',
        secondaryContainer: hclToHex(hue, secondaryChroma * 1.1, 84),
        onSecondaryContainer: hclToHex(hue, secondaryChroma * 0.9, 21),
        onSurface: hclToHex(hue, neutralChroma, 11),
        onSurfaceVariant: hclToHex(hue, neutralVariantChroma, 38),
        treeLine: hclToHex(hue, secondaryChroma * 0.85, 79),
        outlineVariant: hclToHex(hue, neutralVariantChroma, 84),
        ambientGlow: hclToRgba(hue, secondaryChroma * 0.85, 58, 0.14),
        ambientGlowSoft: hclToRgba(hue, secondaryChroma * 0.65, 70, 0.06),
        ...computeTileAccents(/* dark= */ false),
    };

    kLastSeedColor = seedColor;
    kLastScheme = { dark, light };
    return kLastScheme;
}
