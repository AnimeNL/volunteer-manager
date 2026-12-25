// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import { bootstrapDatabase, kBootstrapAdmin, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { kDisplayHelpRequestTarget, tDisplays, tDisplaysRequests } from '@lib/database';

test.describe('Schedule help requests', () => {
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

    test('triages a pending help request via Overview alert and deep link through acknowledge and resolve',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventId, eventSlug, now } = await seedIsolatedScheduleEvent(db, {
                eventDurationDays: 3,
                eventStartOffsetDays: -1,
                prefix: 'help',
                volunteerUserIds: [ kBootstrapAdmin.userId, kBootstrapVolunteer.userId ],
            });

            const displayId = await db.connection.insertInto(tDisplays)
                .values({
                    displayIdentifier: 'MH01',
                    displayLabel: 'Main Hall',
                    displayEventId: eventId,
                    displayCheckIn: now,
                    displayCheckInIp: '127.0.0.1',
                    displayLocked: false,
                })
                .returningLastInsertedId()
                .executeInsert();

            const requestId = await db.connection.insertInto(tDisplaysRequests)
                .values({
                    displayId,
                    requestEventId: eventId,
                    requestReceivedDate: now.subtract({ minutes: 2 }),
                    requestReceivedTarget: kDisplayHelpRequestTarget.Stewards,
                })
                .returningLastInsertedId()
                .executeInsert();

            // (1) Lead sees the urgent alert on Overview.
            await signInVolunteer(page, kBootstrapAdmin);
            await page.goto(`/schedule/${eventSlug}`);
            await expect(page.getByText('Main Hall asks for Stewards')).toBeVisible();

            // (2) Open the notification deep link and verify it redirects to the highlighted item.
            await page.goto(`/schedule/help-request/${requestId}`);
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/help-requests\\?request=${requestId}$`));
            await expect(page.getByText('Needs response')).toBeVisible();

            // (3) Acknowledge the request.
            await page.getByRole('button', { name: 'On my way!' }).click();
            const acknowledgeDialog = page.getByRole('dialog');
            await expect(acknowledgeDialog.getByText('Taking this one?')).toBeVisible();
            await acknowledgeDialog.getByRole('button', { name: 'On my way!' }).click();

            await expect(page.getByText('On the way')).toBeVisible();
            await expect(
                page.getByText(
                    `${kBootstrapAdmin.firstName} ${kBootstrapAdmin.lastName} is on their way`),
            ).toBeVisible();

            // (4) Resolve the request with a summary note and verify it moves to closed history.
            await page.getByRole('button', { name: 'Resolve request' }).click();
            const resolveDialog = page.getByRole('dialog');
            await expect(resolveDialog.getByText('Resolve help request')).toBeVisible();
            await resolveDialog.getByLabel('What happened?')
                .fill('Guided visitor to registration desk.');
            await resolveDialog.getByRole('button', { name: 'Resolve' }).click();

            await expect(page.getByText('Closed requests · 1')).toBeVisible();
            await page.getByText('Main Hall').click();
            await expect(page.getByText('Guided visitor to registration desk.')).toBeVisible();

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('supports one-step direct resolution and blocks unauthorised volunteers',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventId, eventSlug, now } = await seedIsolatedScheduleEvent(db, {
                eventDurationDays: 3,
                eventStartOffsetDays: -1,
                prefix: 'hlp2',
                volunteerUserIds: [ kBootstrapAdmin.userId, kBootstrapVolunteer.userId ],
            });

            const displayId = await db.connection.insertInto(tDisplays)
                .values({
                    displayIdentifier: 'DR01',
                    displayLabel: 'Dealer Room',
                    displayEventId: eventId,
                    displayCheckIn: now,
                    displayCheckInIp: '127.0.0.1',
                    displayLocked: false,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tDisplaysRequests)
                .values({
                    displayId,
                    requestEventId: eventId,
                    requestReceivedDate: now.subtract({ minutes: 3 }),
                    requestReceivedTarget: kDisplayHelpRequestTarget.Crew,
                })
                .executeInsert();

            // (1) Regular volunteer cannot see the Overview alert or open /help-requests.
            const volunteerContext = await browser.newContext();
            try {
                const volunteerPage = await volunteerContext.newPage();
                volunteerPage.on('pageerror', error => pageErrors.push(error.message));

                await signInVolunteer(volunteerPage, kBootstrapVolunteer);
                await volunteerPage.goto(`/schedule/${eventSlug}`);
                await expect(volunteerPage.getByText('Dealer Room')).toHaveCount(0);

                const forbiddenResponse =
                    await volunteerPage.goto(`/schedule/${eventSlug}/help-requests`);
                expect(forbiddenResponse?.status()).toBe(403);
            } finally {
                await volunteerContext.close();
            }

            // (2) Lead resolves the pending request directly in a single step.
            await signInVolunteer(page, kBootstrapAdmin);
            await page.goto(`/schedule/${eventSlug}/help-requests`);
            await page.getByRole('button', { name: 'Resolve' }).click();

            const resolveDialog = page.getByRole('dialog');
            await expect(resolveDialog.getByText('Resolve help request')).toBeVisible();
            await resolveDialog.getByLabel('What happened?')
                .fill('Handled in person at the door.');
            await resolveDialog.getByRole('button', { name: 'Resolve' }).click();

            await expect(page.getByText('Closed requests · 1')).toBeVisible();
            await page.getByText('Dealer Room').click();
            await expect(
                page.getByText(
                    `Resolved directly by ${kBootstrapAdmin.firstName} ${kBootstrapAdmin.lastName}`),
            ).toBeVisible();
            await expect(page.getByText('Handled in person at the door.')).toBeVisible();

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
