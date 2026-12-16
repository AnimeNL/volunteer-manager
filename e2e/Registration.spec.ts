// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import { bootstrapDatabase } from './fixtures/Bootstrap';
import { tTasks, tUsers } from '@lib/database';

const kVolunteerEmail = 'e2e-volunteer@animecon.nl';
const kVolunteerFirstName = 'Alice';
const kVolunteerLastName = 'Tester';
const kVolunteerPassword = 'Correct-Horse-Battery-99!';

test.describe('Volunteer registration', () => {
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

    test('registers a new account, activates via scheduled e-mail link, and signs in',
        async ({ context, page }) => {
            await page.goto('/');

            // (1) Confirm the visitor starts signed out.
            expect(await context.cookies()).toHaveLength(0);

            // (2) Open the authentication dialog and enter a brand-new e-mail address.
            await page.getByText('Sign in').click();
            await expect(page.getByText('Hello there!')).toBeVisible();

            await page.getByLabel('E-mail').fill(kVolunteerEmail);
            await page.getByRole('button', { name: 'Proceed' }).click();

            // (3) Complete the registration form and submit it.
            await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();

            await page.getByLabel('First name').fill(kVolunteerFirstName);
            await page.getByLabel('Last name').fill(kVolunteerLastName);

            await page.getByLabel('Gender').click();
            await page.getByRole('option', { name: 'Female' }).click();

            // MUI X DatePicker renders accessible spinbutton sections (MM / DD / YYYY).
            const dateGroup = page.getByRole('group', { name: /Date of birth/i });
            await dateGroup.getByRole('spinbutton', { name: 'Month' }).fill('06');
            await dateGroup.getByRole('spinbutton', { name: 'Day' }).fill('15');
            await dateGroup.getByRole('spinbutton', { name: 'Year' }).fill('1995');

            await page.getByLabel('Phone number').fill('+31612345678');
            await page.getByLabel('Password', { exact: false }).fill(kVolunteerPassword);
            await page.getByRole('checkbox').check();

            await page.getByRole('button', { name: 'Register' }).click();

            // (4) Confirm the registration confirmation dialog is displayed.
            await expect(
                page.getByText(`Thank you for creating an account, ${kVolunteerFirstName}!`),
            ).toBeVisible();

            await page.getByRole('button', { name: 'Close' }).click();

            // (5) Read the scheduled activation e-mail task from `anime_e2e` and extract the link.
            const scheduledTask = await db.connection.selectFrom(tTasks)
                .where(tTasks.taskName.equals('SendEmailTask'))
                .select({
                    params: tTasks.taskParams,
                })
                .orderBy(tTasks.taskId, 'desc')
                .limit(1)
                .executeSelectOne();

            const taskParams = JSON.parse(scheduledTask.params) as {
                message: { to: string; markdown: string };
            };

            expect(taskParams.message.to).toBe(kVolunteerEmail);

            const linkMatch = taskParams.message.markdown.match(/\/\?registration-request=[^\s)]+/);
            expect(linkMatch).not.toBeNull();

            // (6) Visit the activation link and confirm the account is activated and signed in.
            await page.goto(linkMatch![0]);

            await expect(
                page.getByText(`Your account has been created, ${kVolunteerFirstName}`),
            ).toBeVisible();

            await page.getByRole('button', { name: /Join the .* today!|Close/ }).click();

            const cookies = await context.cookies();
            expect(cookies.some(cookie => cookie.name === 'auth')).toBe(true);

            const activatedRow = await db.connection.selectFrom(tUsers)
                .where(tUsers.username.equals(kVolunteerEmail))
                .select({ activated: tUsers.activated })
                .executeSelectOne();

            expect(activatedRow.activated).toBe(true);
        });
});
