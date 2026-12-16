// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { bootstrapDatabase, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

test.describe('Schedule portal', () => {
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

    test('blocks unauthenticated visitors from opening /schedule/2026', async ({ page }) => {
        const response = await page.goto('/schedule/2026');
        expect(response?.status()).toBe(401);
    });

    test('opens /schedule/2026 for an accepted volunteer and navigates to personal schedule',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];

            page.on('pageerror', error => pageErrors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error')
                    consoleErrors.push(message.text());
            });

            // (1) Grant the seeded volunteer an accepted registration for the 2026 event.
            await db.connection.insertInto(tUsersEvents)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId: 1,
                    teamId: 1,
                    roleId: 1,
                    registrationStatus: kRegistrationStatus.Accepted,
                })
                .executeInsert();

            // (2) Sign in via the landing page authentication dialog.
            await page.goto('/');
            await page.getByText('Sign in').click();
            await expect(page.getByText('Hello there!')).toBeVisible();

            await page.getByLabel('E-mail').fill(kBootstrapVolunteer.email);
            await page.getByRole('button', { name: 'Proceed' }).click();

            await expect(page.getByText('Please enter your password')).toBeVisible();
            await page.getByLabel('Password').fill(kBootstrapVolunteer.password);
            await page.getByRole('button', { name: 'Sign in' }).click();

            await expect(page.getByText(kBootstrapVolunteer.firstName)).toBeVisible();

            // (3) Open the schedule overview portal and confirm it renders without errors.
            const response = await page.goto('/schedule/2026');
            expect(response?.status()).toBe(200);

            const scheduleLink = page.locator('a[href="/schedule/2026/schedule"]').first();
            await expect(scheduleLink).toBeVisible();

            // (4) Navigate to the personal schedule view and verify it loads cleanly.
            await scheduleLink.click();
            await expect(page).toHaveURL(/\/schedule\/2026\/schedule$/);
            await expect(
                page.getByRole('heading', {
                    level: 1,
                    name: `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`,
                }),
            ).toBeVisible();

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('blocks unauthenticated visitors from opening /schedule/2026/offline',
        async ({ page }) => {
            const response = await page.request.get('/schedule/2026/offline');
            expect(response.status()).toBe(401);
        });

    test('renders the offline schedule page for an accepted volunteer',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];

            page.on('pageerror', error => pageErrors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error')
                    consoleErrors.push(message.text());
            });

            await db.connection.insertInto(tUsersEvents)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId: 1,
                    teamId: 1,
                    roleId: 1,
                    registrationStatus: kRegistrationStatus.Accepted,
                })
                .executeInsert();

            await page.goto('/');
            await page.getByText('Sign in').click();
            await expect(page.getByText('Hello there!')).toBeVisible();

            await page.getByLabel('E-mail').fill(kBootstrapVolunteer.email);
            await page.getByRole('button', { name: 'Proceed' }).click();

            await expect(page.getByText('Please enter your password')).toBeVisible();
            await page.getByLabel('Password').fill(kBootstrapVolunteer.password);
            await page.getByRole('button', { name: 'Sign in' }).click();

            await expect(page.getByText(kBootstrapVolunteer.firstName)).toBeVisible();

            const response = await page.goto('/schedule/2026/offline');
            expect(response?.status()).toBe(200);
            expect(response?.headers()['content-type']).toContain('text/html');

            await expect(
                page.getByRole('heading', { level: 1, name: 'Your Schedule' }),
            ).toBeVisible();
            await expect(page.getByText('Offline', { exact: true })).toBeVisible();

            const retryLink = page.getByRole('link', { name: 'Try reconnecting now' });
            await expect(retryLink).toHaveAttribute('href', '/schedule/2026/schedule');

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
