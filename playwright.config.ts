// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { defineConfig } from '@playwright/test';
import path from 'node:path';

const kPort = Number.parseInt(process.env.E2E_PORT || '3001', 10);
const kBaseUrl = `http://localhost:${kPort}`;
const kDatabaseName = process.env.APP_E2E_DATABASE_NAME || 'anime_e2e';

/**
 * Playwright configuration for end-to-end tests. Runs Chromium-only (using the locally installed
 * Chrome channel by default to avoid downloading browser binaries) against an isolated Next.js
 * server connected to the disposable E2E database.
 */
export default defineConfig({
    testDir: path.join(__dirname, 'e2e'),
    outputDir: path.join(__dirname, 'e2e', 'results'),

    // Tests share the disposable E2E database, so execute sequentially to avoid cross-test races.
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    timeout: 30 * 1000,
    expect: {
        // Cold `next dev --turbo` route compiles can exceed Playwright's 5s default.
        timeout: 10 * 1000,
    },

    reporter: [
        [ 'list' ],
        [ 'html', { open: 'never', outputFolder: path.join(__dirname, 'e2e', 'reports') } ],
    ],

    projects: [
        {
            name: 'Chromium',
            use: {
                browserName: 'chromium',
                channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL ?? 'chrome',
                viewport: { width: 1280, height: 800 },
            },
        },
    ],

    use: {
        baseURL: kBaseUrl,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },

    webServer: {
        command: `npx next dev --turbo --port ${kPort}`,
        url: `${kBaseUrl}/statusz`,
        reuseExistingServer: !process.env.CI,
        timeout: 2 * 60 * 1000,
        stdout: 'pipe',
        stderr: 'pipe',
        env: {
            ...process.env,
            APP_DATABASE_NAME: kDatabaseName,
            APP_ENVIRONMENT_OVERRIDE: process.env.APP_ENVIRONMENT_OVERRIDE || 'stewards.team',
            APP_SCHEDULER_ENABLED: '0',
            NEXT_DIST_DIR: '.next-e2e',
            NEXT_TELEMETRY_DISABLED: '1',
        },
    },
});
