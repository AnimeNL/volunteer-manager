// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { createColourInterpolator } from './createColourInterpolator';

describe('createColourInterpolator', () => {
    it('falls back to a grey scale when no valid colours are provided', () => {
        const interpolator = createColourInterpolator('not-a-colour, also-invalid');

        expect(interpolator(0)).toBe('rgb(245, 245, 245)');
        expect(interpolator(0.5)).toBe('rgb(156, 156, 156)');
        expect(interpolator(1)).toBe('rgb(66, 66, 66)');
    });

    it('returns a constant colour when a single colour is provided', () => {
        const interpolator = createColourInterpolator('#ff0000');

        expect(interpolator(0)).toBe('rgb(255, 0, 0)');
        expect(interpolator(0.5)).toBe('rgb(255, 0, 0)');
        expect(interpolator(1)).toBe('rgb(255, 0, 0)');
    });

    it('interpolates between two colours and clamps out-of-range inputs', () => {
        const interpolator = createColourInterpolator('#000000, #ffffff');

        expect(interpolator(-0.5)).toBe('rgb(0, 0, 0)');
        expect(interpolator(0)).toBe('rgb(0, 0, 0)');
        expect(interpolator(0.5)).toBe('rgb(128, 128, 128)');
        expect(interpolator(1)).toBe('rgb(255, 255, 255)');
        expect(interpolator(1.5)).toBe('rgb(255, 255, 255)');
    });

    it('interpolates across multiple colours and skips invalid entries', () => {
        const interpolator = createColourInterpolator('#ff0000, invalid, #00ff00, #0000ff');

        expect(interpolator(0)).toBe('rgb(255, 0, 0)');
        expect(interpolator(0.5)).toBe('rgb(43, 170, 43)');
        expect(interpolator(1)).toBe('rgb(0, 0, 255)');
    });
});
