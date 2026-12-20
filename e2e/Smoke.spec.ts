// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

test.describe('Smoke checks', () => {
    test('returns /statusz JSON metadata with version and dependency details', async ({ request }) => {
        const response = await request.get('/statusz');
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toContain('application/json');
        expect(response.headers()['access-control-allow-origin']).toBe('*');
        expect(response.headers()['cross-origin-resource-policy']).toBe('cross-origin');
        expect(response.headers()['cache-control']).toBe('no-store');

        const preflight = await request.fetch('/statusz', { method: 'OPTIONS' });
        expect(preflight.status()).toBe(204);
        expect(preflight.headers()['access-control-allow-origin']).toBe('*');
        expect(preflight.headers()['access-control-allow-methods']).toContain('GET');

        const body = await response.json();
        const expectedHash = process.env.SOURCE_COMMIT?.substring(0, 7) || 'dev';

        expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
        expect(body.revision).toBe(expectedHash);
        expect(typeof body.date).toBe('string');
        expect(body.date.length).toBeGreaterThan(0);

        for (const dependency of [ 'mui', 'mui-x', 'next', 'node', 'react' ]) {
            expect(typeof body.dependencies?.[dependency]).toBe('string');
            expect(body.dependencies[dependency].length).toBeGreaterThan(0);
        }
    });
});
