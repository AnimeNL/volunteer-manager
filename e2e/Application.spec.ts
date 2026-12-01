// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { bootstrapDatabase, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database/Types';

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

    test('applies to an event, sees pending status, and sees accepted progress options',
        async ({ page }) => {
            await page.goto('/registration/2026/application');

            // (1) Signed-out visitors see a disabled submit button and a sign-in prompt.
            await expect(page.getByText('Please sign in or create an account')).toBeVisible();
            await expect(page.getByRole('button', { name: 'Submit application' })).toBeDisabled();

            // (2) Sign in as the seeded volunteer via the authentication dialog.
            await page.getByText('Please sign in or create an account').click();
            await expect(page.getByText('Hello there!')).toBeVisible();

            await page.getByLabel('E-mail').fill(kBootstrapVolunteer.email);
            await page.getByRole('button', { name: 'Proceed' }).click();

            await expect(page.getByText('Please enter your password')).toBeVisible();
            await page.getByLabel('Password').fill(kBootstrapVolunteer.password);
            await page.getByRole('button', { name: 'Sign in' }).click();

            // (3) Confirm the form now shows the volunteer's identity and an enabled submit button.
            await expect(
                page.getByText(`${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`),
            ).toBeVisible();
            await expect(page.getByRole('button', { name: 'Submit application' })).toBeEnabled();

            // (4) Select required t-shirt preferences and submit the application.
            await page.getByLabel('T-shirt size').click();
            await page.getByRole('option', { name: 'Medium' }).click();

            await page.getByLabel('T-shirt fit').click();
            await page.getByRole('option', { name: 'Regular' }).click();

            await page.getByRole('button', { name: 'Submit application' }).click();

            // (5) Confirm the pending application status is shown and persisted in `anime_e2e`.
            await expect(
                page.getByText(
                    `${kBootstrapVolunteer.firstName}, your application has been received.`),
            ).toBeVisible();

            const application = await db.connection.selectFrom(tUsersEvents)
                .where(tUsersEvents.userId.equals(kBootstrapVolunteer.userId))
                    .and(tUsersEvents.eventId.equals(1))
                .select({ status: tUsersEvents.registrationStatus })
                .executeSelectOne();

            expect(application.status).toBe(kRegistrationStatus.Registered);

            // (6) Accept the application in the database and verify progress options appear.
            await db.connection.update(tUsersEvents)
                .set({ registrationStatus: kRegistrationStatus.Accepted })
                .where(tUsersEvents.userId.equals(kBootstrapVolunteer.userId))
                    .and(tUsersEvents.eventId.equals(1))
                .executeUpdate();

            await page.reload();

            await expect(
                page.getByText(
                    `${kBootstrapVolunteer.firstName}, your application has been accepted.`),
            ).toBeVisible();
            await expect(page.getByText('Your application has been accepted!')).toBeVisible();
            await expect(
                page.getByRole('link', { name: /AnimeCon 2026 Volunteer Portal/ }),
            ).toBeVisible();
        });
});
