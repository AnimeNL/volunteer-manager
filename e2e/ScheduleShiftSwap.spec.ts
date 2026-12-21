// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';

import { E2eDatabase } from './fixtures/Database';
import {
    bootstrapDatabase, kBootstrapAdmin, kBootstrapSecondVolunteer, kBootstrapVolunteer,
} from './fixtures/Bootstrap';
import {
    kEventAvailabilityStatus, kRegistrationStatus, tEnvironmentsEvents, tEvents, tEventsTeams,
    tSchedule, tShifts, tShiftsCategories, tUsersEvents,
} from '@lib/database';

/**
 * Seeds an isolated event, two accepted same-team volunteers, and two non-overlapping future shifts
 * so each test gets a fresh `EventState` without colliding with permanent server caches.
 */
async function seedShiftSwapScenario(db: E2eDatabase) {
    const connection = db.connection;
    const now = Temporal.Now.zonedDateTimeISO('UTC');
    const eventStart = now.add({ days: 30 });
    const eventEnd = now.add({ days: 32 });
    const eventSlug = `swap-${crypto.randomBytes(4).toString('hex')}`;

    const eventId = await connection.insertInto(tEvents)
        .values({
            eventName: `AnimeCon 2026: ${eventSlug}`,
            eventShortName: 'AnimeCon 2026',
            eventSlug,
            eventStartTime: eventStart,
            eventEndTime: eventEnd,
            eventTimingPublished: true,
            eventAvailabilityStatus: kEventAvailabilityStatus.Available,
            eventLocation: 'Broodfabriek, Rijswijk',
            eventTimezone: 'Europe/Amsterdam',
        })
        .returningLastInsertedId()
        .executeInsert();

    await connection.insertInto(tEventsTeams)
        .values({
            eventId,
            teamId: 1,
            teamTargetSize: 20,
            enableTeam: true,
        })
        .executeInsert();

    await connection.insertInto(tEnvironmentsEvents)
        .values({
            environmentId: 1,
            eventId,
            environmentAcceptApplicationsStart: now.subtract({ days: 7 }),
            environmentAcceptApplicationsEnd: now.add({ days: 21 }),
            environmentPublishContentStart: now.subtract({ days: 7 }),
            environmentPublishContentEnd: now.add({ days: 60 }),
            environmentPublishPortalStart: now.subtract({ days: 1 }),
            environmentPublishPortalEnd: now.add({ days: 35 }),
        })
        .executeInsert();

    await connection.insertInto(tUsersEvents)
        .values([
            {
                userId: kBootstrapVolunteer.userId,
                eventId,
                teamId: 1,
                roleId: 1,
                registrationStatus: kRegistrationStatus.Accepted,
            },
            {
                userId: kBootstrapSecondVolunteer.userId,
                eventId,
                teamId: 1,
                roleId: 1,
                registrationStatus: kRegistrationStatus.Accepted,
            },
        ])
        .executeInsert();

    const shiftCategoryId = await connection.insertInto(tShiftsCategories)
        .values({
            shiftCategoryName: 'Stewarding',
            shiftCategoryColour: '#1b5e20',
            shiftCategoryExcitement: 0.5,
            shiftCategoryCountContribution: true,
            shiftCategoryOrder: 1,
        })
        .returningLastInsertedId()
        .executeInsert();

    const requesterShiftName = 'Main Entrance';
    const targetShiftName = 'Bag Check';

    const requesterShiftId = await connection.insertInto(tShifts)
        .values({
            eventId,
            teamId: 1,
            shiftCategoryId,
            shiftName: requesterShiftName,
            shiftExcitement: 0.5,
        })
        .returningLastInsertedId()
        .executeInsert();

    const targetShiftId = await connection.insertInto(tShifts)
        .values({
            eventId,
            teamId: 1,
            shiftCategoryId,
            shiftName: targetShiftName,
            shiftExcitement: 0.5,
        })
        .returningLastInsertedId()
        .executeInsert();

    await connection.insertInto(tSchedule)
        .values([
            {
                userId: kBootstrapVolunteer.userId,
                eventId,
                shiftId: requesterShiftId,
                scheduleTimeStart: eventStart.add({ hours: 2 }),
                scheduleTimeEnd: eventStart.add({ hours: 4 }),
                scheduleUpdatedBy: kBootstrapAdmin.userId,
                scheduleUpdated: now,
            },
            {
                userId: kBootstrapSecondVolunteer.userId,
                eventId,
                shiftId: targetShiftId,
                scheduleTimeStart: eventStart.add({ hours: 6 }),
                scheduleTimeEnd: eventStart.add({ hours: 8 }),
                scheduleUpdatedBy: kBootstrapAdmin.userId,
                scheduleUpdated: now,
            },
        ])
        .executeInsert();

    return { eventSlug, requesterShiftName, targetShiftName };
}

/**
 * Signs a volunteer in through the landing-page authentication dialog.
 */
async function signIn(
    page: Page,
    volunteer: { email: string; firstName: string; password: string })
{
    await page.goto('/');
    await page.getByText('Sign in').click();
    await expect(page.getByText('Hello there!')).toBeVisible();

    await page.getByLabel('E-mail').fill(volunteer.email);
    await page.getByRole('button', { name: 'Proceed' }).click();

    await expect(page.getByText('Please enter your password')).toBeVisible();
    await page.getByLabel('Password').fill(volunteer.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText(volunteer.firstName)).toBeVisible();
}

test.describe('Schedule shift swaps', () => {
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

    test('allows two volunteers to swap shifts via an invite link',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];

            page.on('pageerror', error => pageErrors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error')
                    consoleErrors.push(message.text());
            });

            const { eventSlug, requesterShiftName, targetShiftName } =
                await seedShiftSwapScenario(db);

            // (1) Volunteer A signs in, opens Volunteer B's schedule, and creates a swap link.
            await signIn(page, kBootstrapVolunteer);

            const rosterResponse = await page.goto(`/schedule/${eventSlug}/volunteers`);
            expect(rosterResponse?.status()).toBe(200);

            const colleagueName =
                `${kBootstrapSecondVolunteer.firstName} ${kBootstrapSecondVolunteer.lastName}`;
            await page.getByText(colleagueName).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/volunteers/${kBootstrapSecondVolunteer.userId}$`),
            );

            await page.getByText(targetShiftName).click();
            await page.getByRole('button', { name: 'Swap' }).click();

            await expect(page.getByText(`Swap with ${colleagueName}?`)).toBeVisible();
            await expect(page.getByText(requesterShiftName)).toBeVisible();
            await page.getByRole('button', { name: 'Create swap link' }).click();

            await expect(page.getByText(`Share swap link with ${colleagueName}`)).toBeVisible();
            const swapUrlPattern = new RegExp(`/schedule/${eventSlug}/swap/[A-Za-z0-9_-]+`);
            const swapUrlText = await page.getByText(swapUrlPattern).textContent();
            const swapPath = swapUrlText?.match(swapUrlPattern)?.[0];
            expect(swapPath).toBeTruthy();

            await page.getByRole('button', { name: 'Done' }).click();

            // (2) Volunteer A sees the pending-swap banner on their own schedule.
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByText(requesterShiftName).click();
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toBeVisible();

            // (3) Volunteer B signs in on a separate context, opens the link, and accepts.
            const recipientContext = await browser.newContext();
            try {
                const recipientPage = await recipientContext.newPage();
                recipientPage.on('pageerror', error => pageErrors.push(error.message));
                recipientPage.on('console', message => {
                    if (message.type() === 'error')
                        consoleErrors.push(message.text());
                });

                await signIn(recipientPage, kBootstrapSecondVolunteer);
                await recipientPage.goto(swapPath!);

                await expect(recipientPage.getByText('You give up')).toBeVisible();
                await expect(recipientPage.getByText(targetShiftName)).toBeVisible();
                await expect(recipientPage.getByText('You take')).toBeVisible();
                await expect(recipientPage.getByText(requesterShiftName)).toBeVisible();

                await recipientPage.getByRole('button', { name: 'Accept swap' }).click();
                await expect(recipientPage.getByText('Shifts swapped')).toBeVisible();

                await recipientPage.getByRole('link', { name: 'Back to your schedule' }).click();
                await expect(recipientPage).toHaveURL(
                    new RegExp(`/schedule/${eventSlug}/schedule$`),
                );
                await expect(recipientPage.getByText(requesterShiftName)).toBeVisible();
                await expect(recipientPage.getByText(targetShiftName)).toHaveCount(0);
            } finally {
                await recipientContext.close();
            }

            // (4) Volunteer A refreshes their schedule and sees the swapped shift.
            await page.reload();
            await expect(page.getByText(targetShiftName)).toBeVisible();
            await expect(page.getByText(requesterShiftName)).toHaveCount(0);
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
