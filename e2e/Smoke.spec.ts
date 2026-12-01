// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { loadSchemaDefinitions } from './fixtures/DatabaseSchema';
import { tEnvironments } from '@lib/database';

test.describe('Smoke checks', () => {
    test('renders /statusz with build metadata and no runtime errors', async ({ page }) => {
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];

        page.on('pageerror', error => pageErrors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error')
                consoleErrors.push(message.text());
        });

        const response = await page.goto('/statusz');
        expect(response?.status()).toBe(200);

        const expectedHash = `[${process.env.SOURCE_COMMIT?.substring(0, 7) || 'dev'}]`;

        await expect(page.getByText(/^Version \d+\.\d+\.\d+/)).toBeVisible();
        await expect(page.getByText(expectedHash, { exact: false })).toBeVisible();
        await expect(page.getByText('Next.js version')).toBeVisible();
        await expect(page.getByText('Node.js version')).toBeVisible();
        await expect(page.getByText('React version')).toBeVisible();

        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);
    });

    test('bootstraps the disposable E2E database from ts-sql.scheme.yaml', async () => {
        const { tables } = await loadSchemaDefinitions();
        const db = new E2eDatabase();

        try {
            const environmentCount = await db.connection.selectFrom(tEnvironments)
                .selectCountAll()
                .executeSelectOne();

            expect(environmentCount).toBeGreaterThanOrEqual(0);
            expect(tables.length).toBeGreaterThan(0);
        } finally {
            await db.close();
        }
    });
});
