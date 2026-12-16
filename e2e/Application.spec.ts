// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { bootstrapDatabase, kBootstrapAdmin, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { tUsersEvents, tUsersEventsPreferencesParticipation } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

async function signInWithDialog(page: Page, email: string, password: string): Promise<void> {
    await expect(page.getByText('Hello there!')).toBeVisible();
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Proceed' }).click();

    await expect(page.getByText('Please enter your password')).toBeVisible();
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Event application & progress', () => {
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

    test('applies to an event, gets approved in admin, and accesses the portal',
        async ({ browser, page }) => {
            test.slow();
            await page.goto('/registration/2026/application');

            // (1) Signed-out visitors see a disabled submit button and a sign-in prompt.
            await expect(page.getByText('Please sign in or create an account')).toBeVisible();
            await expect(page.getByRole('button', { name: 'Submit application' })).toBeDisabled();

            // (2) Sign in as the seeded volunteer via the authentication dialog.
            await page.getByText('Please sign in or create an account').click();
            await signInWithDialog(page, kBootstrapVolunteer.email, kBootstrapVolunteer.password);

            await expect(
                page.getByText(`${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`),
            ).toBeVisible();
            await expect(page.getByRole('button', { name: 'Submit application' })).toBeEnabled();

            // (3) Select required t-shirt preferences and submit the application.
            await page.getByLabel('T-shirt size').click();
            await page.getByRole('option', { name: 'Medium' }).click();
            await page.getByLabel('T-shirt fit').click();
            await page.getByRole('option', { name: 'Regular' }).click();
            await page.getByRole('button', { name: 'Submit application' }).click();

            await expect(
                page.getByText(
                    `${kBootstrapVolunteer.firstName}, your application has been received.`),
            ).toBeVisible();

            // (4) Approve the application in the admin portal as a root administrator.
            const adminContext = await browser.newContext();
            try {
                const adminPage = await adminContext.newPage();
                await adminPage.goto('/');
                await adminPage.getByText('Sign in').click();
                await signInWithDialog(adminPage, kBootstrapAdmin.email, kBootstrapAdmin.password);
                await expect(adminPage.getByText(kBootstrapAdmin.firstName)).toBeVisible();

                await adminPage.goto('/admin/events/2026/stewards/applications');
                await expect(
                    adminPage.getByText(
                        `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`),
                ).toBeVisible();

                await adminPage.getByRole('button', { name: 'Approve' }).click();
                await adminPage.getByText('Silent', { exact: true }).click();
                await adminPage.getByRole('button', { name: 'Continue' }).click();
                await expect(adminPage.getByText('There are no pending applications!')).toBeVisible();
            } finally {
                await adminContext.close();
            }

            // (5) Reload the volunteer's page, confirm accepted status, and open the schedule portal.
            await page.reload();
            await expect(
                page.getByText(
                    `${kBootstrapVolunteer.firstName}, your application has been accepted.`),
            ).toBeVisible();
            await expect(
                page.getByRole('link', { name: /AnimeCon 2026 Volunteer Portal/ }),
            ).toBeVisible();

            const portalResponse = await page.goto('/schedule/2026');
            expect(portalResponse?.status()).toBe(200);
            await expect(page.locator('a[href="/schedule/2026/schedule"]').first()).toBeVisible();
        });

    test('updates hotel, training, and participation preferences after acceptance',
        async ({ page }) => {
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
            await signInWithDialog(page, kBootstrapVolunteer.email, kBootstrapVolunteer.password);
            await expect(page.getByText(kBootstrapVolunteer.firstName)).toBeVisible();

            await page.goto('/registration/2026/application/stewards');

            // (1) Update hotel preferences.
            await page.getByRole('link', { name: /Do you want to reserve a hotel room\?/ }).click();
            await page.getByLabel('Would you like a hotel room?').click();
            await page.getByRole('option', { name: 'No, I don\'t need a hotel room' }).click();
            await page.getByRole('button', { name: 'Save your preferences' }).click();
            await expect(page.getByText('Your preferences have been updated.')).toBeVisible();

            await page.goto('/registration/2026/application/stewards');
            await expect(page.getByText('You don\'t need a hotel room booking')).toBeVisible();

            // (2) Update training preferences.
            await page.getByRole('link', { name: /Do you want to join our professional training\?/ })
                .click();
            await page.getByLabel('Would you like to participate in the training?').click();
            await page.getByRole('option', { name: 'No, I will skip this year' }).click();
            await page.getByRole('button', { name: 'Update my preferences' }).click();
            await expect(page.getByText('Your preferences have been updated.'))
                .toBeVisible();

            await page.goto('/registration/2026/application/stewards');
            await expect(page.getByText('You would like to skip the training this year'))
                .toBeVisible();

            // (3) Update participation preferences.
            await page.getByRole('link', { name: 'Your application has been accepted!' }).click();
            await page.getByLabel('T-shirt size').click();
            await page.getByRole('option', { name: 'Large' }).click();
            await page.getByLabel('T-shirt fit').click();
            await page.getByRole('option', { name: 'Regular' }).click();
            await page.getByLabel('Include in credit reel?').click();
            await page.getByRole('option', { name: 'Yes' }).click();
            await page.getByLabel('Include on social media?').click();
            await page.getByRole('option', { name: 'Yes' }).click();
            await page.getByLabel('Any dietary restrictions?').fill('Vegetarian');
            await page.getByRole('button', { name: 'Save changes' }).click();

            await expect(
                page.getByText('Your preferences have been updated.'),
            ).toBeVisible();

            const saved = await db.connection.selectFrom(tUsersEventsPreferencesParticipation)
                .where(tUsersEventsPreferencesParticipation.userId.equals(
                    kBootstrapVolunteer.userId))
                    .and(tUsersEventsPreferencesParticipation.eventId.equals(1))
                    .and(tUsersEventsPreferencesParticipation.preferenceVersionIsLatest.equals(
                        true))
                .select({ dietary: tUsersEventsPreferencesParticipation.participationDietary })
                .executeSelectOne();

            expect(saved.dietary).toBe('Vegetarian');
        });
});
