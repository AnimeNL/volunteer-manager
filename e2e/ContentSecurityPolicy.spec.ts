// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type Page, expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { bootstrapDatabase, kBootstrapAdmin, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

interface CspViolationRecord {
    blockedURI: string;
    effectiveDirective: string;
    sourceFile: string;
}

async function installCspViolationCollector(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const violations: CspViolationRecord[] = [];
        (globalThis as Record<string, unknown>).__cspViolations = violations;

        document.addEventListener('securitypolicyviolation', event => {
            violations.push({
                blockedURI: event.blockedURI,
                effectiveDirective: event.effectiveDirective,
                sourceFile: event.sourceFile,
            });
        });
    });
}

async function readCspViolations(page: Page): Promise<CspViolationRecord[]> {
    return await page.evaluate(() => {
        return ((globalThis as Record<string, unknown>).__cspViolations as CspViolationRecord[]) ?? [];
    });
}

function extractNonce(headerValue: string): string | undefined {
    const match = headerValue.match(/'nonce-([^']+)'/);
    return match?.[1];
}

test.describe('Content Security Policy', () => {
    let db: E2eDatabase;

    test.beforeAll(() => {
        db = new E2eDatabase();
    });

    test.afterAll(async () => {
        await db.close();
    });

    test.beforeEach(async () => {
        await bootstrapDatabase(db);
    });

    test('emits unique per-request CSP nonces and reporting headers with zero violations on public pages',
        async ({ page }) => {
            await installCspViolationCollector(page);

            const homeResponse = await page.goto('/');
            expect(homeResponse?.status()).toBe(200);

            const headers = homeResponse?.headers() ?? {};
            const cspHeader =
                headers['content-security-policy'] ?? headers['content-security-policy-report-only'];

            expect(cspHeader).toBeDefined();
            expect(cspHeader).toContain("'strict-dynamic'");
            expect(cspHeader).toContain("object-src 'none'");
            expect(cspHeader).toContain("frame-ancestors 'none'");
            expect(cspHeader).toContain('report-to csp-endpoint');
            expect(headers['reporting-endpoints']).toBe('csp-endpoint="/api/csp-report"');
            expect(headers['cross-origin-opener-policy']).toBe('same-origin');
            expect(headers['cross-origin-resource-policy']).toBe('same-origin');
            expect(headers['permissions-policy']).toBe(
                'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
            expect(headers['x-powered-by']).toBeUndefined();

            const firstNonce = extractNonce(cspHeader ?? '');
            expect(firstNonce).toBeTruthy();

            const secondResponse = await page.goto('/');
            expect(secondResponse?.status()).toBe(200);

            const secondHeaders = secondResponse?.headers() ?? {};
            const secondCsp =
                secondHeaders['content-security-policy'] ??
                secondHeaders['content-security-policy-report-only'];

            const secondNonce = extractNonce(secondCsp ?? '');
            expect(secondNonce).toBeTruthy();
            expect(secondNonce).not.toBe(firstNonce);

            expect(await readCspViolations(page)).toEqual([]);
        });

    test('renders authenticated admin and schedule routes with zero CSP violations',
        async ({ page }) => {
            await db.connection.insertInto(tUsersEvents)
                .values({
                    userId: kBootstrapAdmin.userId,
                    eventId: 1,
                    teamId: 1,
                    roleId: 1,
                    registrationStatus: kRegistrationStatus.Accepted,
                })
                .executeInsert();

            await installCspViolationCollector(page);

            await page.goto('/');
            await page.getByText('Sign in').click();
            await expect(page.getByText('Hello there!')).toBeVisible();

            await page.getByLabel('E-mail').fill(kBootstrapAdmin.email);
            await page.getByRole('button', { name: 'Proceed' }).click();

            await expect(page.getByText('Please enter your password')).toBeVisible();
            await page.getByLabel('Password').fill(kBootstrapAdmin.password);
            await page.getByRole('button', { name: 'Sign in' }).click();
            await expect(page.getByRole('dialog')).not.toBeVisible();

            const adminResponse = await page.goto('/admin');
            expect(adminResponse?.status()).toBe(200);
            await expect(page.getByText(kBootstrapAdmin.firstName).first()).toBeVisible();
            expect(await readCspViolations(page)).toEqual([]);

            const logsResponse = await page.goto('/admin/system/diagnostics/logs');
            expect(logsResponse?.status()).toBe(200);
            await expect(page.getByRole('grid')).toBeVisible();

            const logsHeaders = logsResponse?.headers() ?? {};
            const logsCsp =
                logsHeaders['content-security-policy'] ??
                logsHeaders['content-security-policy-report-only'];
            const logsNonce = extractNonce(logsCsp ?? '');
            expect(logsNonce).toBeTruthy();

            const dataGridStyleNonce = await page.evaluate(() => {
                const style = document.querySelector<HTMLStyleElement>(
                    'style[href^="/MuiDataGridVariables-"]');
                return style?.nonce;
            });
            expect(dataGridStyleNonce).toBe(logsNonce);
            expect(await readCspViolations(page)).toEqual([]);

            const permissionsUrl =
                `/admin/organisation/accounts/${kBootstrapVolunteer.userId}/permissions`;
            const permissionsResponse = await page.goto(permissionsUrl);
            expect(permissionsResponse?.status()).toBe(200);
            await expect(page.getByRole('treegrid')).toBeVisible();

            const permissionsHeaders = permissionsResponse?.headers() ?? {};
            const permissionsCsp =
                permissionsHeaders['content-security-policy'] ??
                permissionsHeaders['content-security-policy-report-only'];
            const permissionsNonce = extractNonce(permissionsCsp ?? '');
            expect(permissionsNonce).toBeTruthy();

            await page.getByRole('treegrid').getByRole('checkbox').first().click();
            await page.getByRole('button', { name: 'Save changes' }).click();
            await expect(page.getByRole('button', { name: 'Save changes' })).not.toBeVisible();

            const refreshedNonces = await page.evaluate(() => {
                const style = document.querySelector<HTMLStyleElement>(
                    'style[href^="/MuiDataGridVariables-"]');
                return {
                    dataGridStyleNonce: style?.nonce,
                    webpackNonce: (globalThis as { __webpack_nonce__?: string }).__webpack_nonce__,
                };
            });
            expect(refreshedNonces.webpackNonce).toBe(permissionsNonce);
            expect(refreshedNonces.dataGridStyleNonce).toBe(permissionsNonce);
            expect(await readCspViolations(page)).toEqual([]);

            const scheduleResponse = await page.goto('/schedule/2026');
            expect(scheduleResponse?.status()).toBe(200);
            await expect(page.locator('a[href="/schedule/2026/schedule"]').first()).toBeVisible();
            expect(await readCspViolations(page)).toEqual([]);
        });
});
