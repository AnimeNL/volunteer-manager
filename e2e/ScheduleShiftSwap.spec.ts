// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import {
    bootstrapDatabase, kBootstrapAdmin, kBootstrapSecondVolunteer, kBootstrapVolunteer,
} from './fixtures/Bootstrap';
import { tSchedule, tShifts } from '@lib/database';

/**
 * Seeds an isolated event, two accepted same-team volunteers, and two non-overlapping future shifts
 * so each test gets a fresh `EventState` without colliding with permanent server caches.
 */
async function seedShiftSwapScenario(db: E2eDatabase) {
    const connection = db.connection;
    const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
        await seedIsolatedScheduleEvent(db, {
            prefix: 'swap',
            volunteerUserIds: [
                kBootstrapVolunteer.userId,
                kBootstrapSecondVolunteer.userId,
            ],
        });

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
 * Parameters accepted by `createSwapInviteLink`.
 */
interface CreateSwapInviteParams {
    /** Full display name of the colleague. */
    colleagueName: string;
    /** Event slug for the active scenario. */
    eventSlug: string;
    /** Shift name offered by the signed-in requester. */
    requesterShiftName: string;
    /** Shift name held by the colleague. */
    targetShiftName: string;
}

/**
 * Opens the unified Offer page from `requesterShiftName`, initiates a swap for `targetShiftName`,
 * and returns the generated `/schedule/<event>/swap/<token>` path.
 */
async function createSwapInviteLink(
    page: Page, params: CreateSwapInviteParams): Promise<string>
{
    const {
        colleagueName, eventSlug, requesterShiftName, targetShiftName,
    } = params;

    await page.goto(`/schedule/${eventSlug}/schedule`);
    await page.getByText(requesterShiftName).click();
    await page.getByRole('link', { name: 'Offer' }).click();

    await expect(page).toHaveURL(new RegExp(`/schedule/${eventSlug}/schedule/offer/\\d+$`));
    await expect(page.getByText(targetShiftName)).toBeVisible();
    await page.getByRole('button', { name: 'Swap' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(`Swap with ${colleagueName}?`)).toBeVisible();
    await expect(dialog.getByText(requesterShiftName)).toBeVisible();
    await expect(dialog.getByText(targetShiftName)).toBeVisible();
    await dialog.getByRole('button', { name: 'Create swap link' }).click();

    await expect(dialog.getByText(`Share swap link with ${colleagueName}`)).toBeVisible();
    const swapUrlPattern = new RegExp(`/schedule/${eventSlug}/swap/[A-Za-z0-9_-]+`);
    const swapUrlText = await dialog.getByText(swapUrlPattern).textContent();
    const swapPath = swapUrlText?.match(swapUrlPattern)?.[0];
    expect(swapPath).toBeTruthy();

    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page).toHaveURL(new RegExp(`/schedule/${eventSlug}/schedule\\?shift=\\d+$`));
    return swapPath!;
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

    test('allows two volunteers to swap shifts via own-shift entry, self-view, and Overview',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventSlug, requesterShiftName, targetShiftName } =
                await seedShiftSwapScenario(db);
            const requesterName =
                `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`;
            const colleagueName =
                `${kBootstrapSecondVolunteer.firstName} ${kBootstrapSecondVolunteer.lastName}`;

            // (1) Volunteer A initiates the swap from their own shift via the unified Offer page.
            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByText(requesterShiftName).click();
            await page.getByRole('link', { name: 'Offer' }).click();

            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/schedule/offer/\\d+$`),
            );
            await expect(page.getByText(targetShiftName)).toBeVisible();
            await page.getByRole('button', { name: 'Swap' }).click();

            const dialog = page.getByRole('dialog');
            await expect(dialog.getByText(`Swap with ${colleagueName}?`)).toBeVisible();
            await expect(dialog.getByText('You give up')).toBeVisible();
            await expect(dialog.getByText(requesterShiftName)).toBeVisible();
            await expect(dialog.getByText('You take')).toBeVisible();
            await expect(dialog.getByText(targetShiftName)).toBeVisible();

            await dialog.getByRole('button', { name: 'Create swap link' }).click();
            await expect(dialog.getByText(`Share swap link with ${colleagueName}`)).toBeVisible();

            const swapUrlPattern = new RegExp(`/schedule/${eventSlug}/swap/[A-Za-z0-9_-]+`);
            const swapUrlText = await dialog.getByText(swapUrlPattern).textContent();
            const swapPath = swapUrlText?.match(swapUrlPattern)?.[0];
            expect(swapPath).toBeTruthy();

            await dialog.getByRole('button', { name: 'Done' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/schedule\\?shift=\\d+$`),
            );

            // (2) Volunteer A sees the requester self-view when opening their own invite link.
            await page.goto(swapPath!);
            await expect(page.getByText(`Waiting for ${colleagueName} to respond.`)).toBeVisible();
            await expect(page.getByText('You give up')).toBeVisible();
            await expect(page.getByText(requesterShiftName)).toBeVisible();
            await expect(page.getByText('You take')).toBeVisible();
            await expect(page.getByText(targetShiftName)).toBeVisible();
            await expect(page.getByRole('button', { name: 'Cancel invite' })).toBeVisible();
            await expect(page.getByRole('button', { name: 'Accept swap' })).toHaveCount(0);

            // (3) Volunteer A sees the pending-swap banner on their own schedule.
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByText(requesterShiftName).click();
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toBeVisible();

            // (4) Volunteer B discovers the incoming request on Overview and accepts it.
            const recipientContext = await browser.newContext();
            try {
                const recipientPage = await recipientContext.newPage();
                attachErrorCollectors(recipientPage, pageErrors, consoleErrors);

                await signInVolunteer(recipientPage, kBootstrapSecondVolunteer);
                await recipientPage.goto(`/schedule/${eventSlug}`);

                const incomingCard = recipientPage.getByText('1 shift swap request');
                await expect(incomingCard).toBeVisible();
                await incomingCard.click();

                await recipientPage.getByText(requesterName).click();
                await expect(recipientPage).toHaveURL(new RegExp(`${swapPath!}$`));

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

            // (5) Volunteer A refreshes their schedule and sees the swapped shift.
            await page.reload();
            await expect(page.getByText(targetShiftName)).toBeVisible();
            await expect(page.getByText(requesterShiftName)).toHaveCount(0);
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('leaves schedules unchanged when the recipient declines a swap invite',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventSlug, requesterShiftName, targetShiftName } =
                await seedShiftSwapScenario(db);
            const colleagueName =
                `${kBootstrapSecondVolunteer.firstName} ${kBootstrapSecondVolunteer.lastName}`;

            await signInVolunteer(page, kBootstrapVolunteer);
            const swapPath = await createSwapInviteLink(page, {
                colleagueName,
                eventSlug,
                requesterShiftName,
                targetShiftName,
            });

            const recipientContext = await browser.newContext();
            try {
                const recipientPage = await recipientContext.newPage();
                attachErrorCollectors(recipientPage, pageErrors, consoleErrors);

                await signInVolunteer(recipientPage, kBootstrapSecondVolunteer);
                await recipientPage.goto(swapPath);

                await expect(recipientPage.getByText('You give up')).toBeVisible();
                await expect(recipientPage.getByText(targetShiftName)).toBeVisible();
                await expect(recipientPage.getByText('You take')).toBeVisible();
                await expect(recipientPage.getByText(requesterShiftName)).toBeVisible();

                await recipientPage.getByRole('button', { name: 'Decline' }).click();
                await expect(recipientPage.getByText('Swap declined')).toBeVisible();
                await expect(
                    recipientPage.getByRole('button', { name: 'Accept swap' }),
                ).toHaveCount(0);

                await recipientPage.getByRole('link', { name: 'Back to your schedule' }).click();
                await expect(recipientPage.getByText(targetShiftName)).toBeVisible();
                await expect(recipientPage.getByText(requesterShiftName)).toHaveCount(0);
            } finally {
                await recipientContext.close();
            }

            await page.goto(`/schedule/${eventSlug}/schedule`);
            await expect(page.getByText(requesterShiftName)).toBeVisible();
            await expect(page.getByText(targetShiftName)).toHaveCount(0);

            await page.getByText(requesterShiftName).click();
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('allows the requester to cancel a pending swap invite before acceptance',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventSlug, requesterShiftName, targetShiftName } =
                await seedShiftSwapScenario(db);
            const colleagueName =
                `${kBootstrapSecondVolunteer.firstName} ${kBootstrapSecondVolunteer.lastName}`;

            await signInVolunteer(page, kBootstrapVolunteer);
            const swapPath = await createSwapInviteLink(page, {
                colleagueName,
                eventSlug,
                requesterShiftName,
                targetShiftName,
            });

            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByText(requesterShiftName).click();
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toBeVisible();

            await page.getByRole('button', { name: 'Cancel' }).click();
            await expect(
                page.getByText(`Swap invite pending with ${colleagueName}`),
            ).toHaveCount(0);

            const recipientContext = await browser.newContext();
            try {
                const recipientPage = await recipientContext.newPage();
                attachErrorCollectors(recipientPage, pageErrors, consoleErrors);

                await signInVolunteer(recipientPage, kBootstrapSecondVolunteer);
                await recipientPage.goto(swapPath);

                await expect(recipientPage.getByText('Swap cancelled')).toBeVisible();
                await expect(
                    recipientPage.getByRole('button', { name: 'Accept swap' }),
                ).toHaveCount(0);

                await recipientPage.getByRole('link', { name: 'Back to your schedule' }).click();
                await expect(recipientPage.getByText(targetShiftName)).toBeVisible();
                await expect(recipientPage.getByText(requesterShiftName)).toHaveCount(0);
            } finally {
                await recipientContext.close();
            }

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
