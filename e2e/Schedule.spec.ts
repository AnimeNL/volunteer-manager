// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import {
    bootstrapDatabase, kBootstrapAdmin, kBootstrapSecondVolunteer, kBootstrapVolunteer,
} from './fixtures/Bootstrap';
import { tSchedule, tShifts } from '@lib/database';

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
        await expect(
            page.getByRole('heading', { level: 1, name: 'Sign in required' }),
        ).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Return to the Volunteer Portal' }),
        ).toHaveAttribute('href', '/');
    });

    test('opens an event schedule overview for an accepted volunteer and shows shift details',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            // (1) Seed an isolated event with two colleagues sharing the same future shift.
            const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
                await seedIsolatedScheduleEvent(db, {
                    prefix: 'sched',
                    volunteerUserIds: [
                        kBootstrapVolunteer.userId,
                        kBootstrapSecondVolunteer.userId,
                    ],
                });

            const shiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId: 1,
                    shiftCategoryId,
                    shiftName: 'Main Entrance',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tSchedule)
                .values([
                    {
                        userId: kBootstrapVolunteer.userId,
                        eventId,
                        shiftId,
                        scheduleTimeStart: eventStart.add({ hours: 2 }),
                        scheduleTimeEnd: eventStart.add({ hours: 4 }),
                        scheduleUpdatedBy: kBootstrapAdmin.userId,
                        scheduleUpdated: now,
                    },
                    {
                        userId: kBootstrapSecondVolunteer.userId,
                        eventId,
                        shiftId,
                        scheduleTimeStart: eventStart.add({ hours: 2 }),
                        scheduleTimeEnd: eventStart.add({ hours: 4 }),
                        scheduleUpdatedBy: kBootstrapAdmin.userId,
                        scheduleUpdated: now,
                    },
                ])
                .executeInsert();

            // (2) Sign in via the landing page authentication dialog.
            await signInVolunteer(page, kBootstrapVolunteer);

            // (3) Open the schedule overview portal and confirm it renders without errors.
            const response = await page.goto(`/schedule/${eventSlug}`);
            expect(response?.status()).toBe(200);

            const scheduleLink = page.locator(`a[href="/schedule/${eventSlug}/schedule"]`).first();
            await expect(scheduleLink).toBeVisible();

            // (4) Navigate to the personal schedule view and expand the shift details.
            await scheduleLink.click();
            await expect(page).toHaveURL(new RegExp(`/schedule/${eventSlug}/schedule$`));
            await expect(
                page.getByRole('heading', {
                    level: 1,
                    name: `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`,
                }),
            ).toBeVisible();

            await page.getByText('Main Entrance').click();
            await expect(page.getByText('Working with · 1')).toBeVisible();
            await expect(
                page.getByText(
                    `${kBootstrapSecondVolunteer.firstName} ${kBootstrapSecondVolunteer.lastName}`),
            ).toBeVisible();
            await expect(page.getByText('No relief')).toBeVisible();

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('blocks unauthenticated visitors from opening /schedule/2026/offline',
        async ({ page }) => {
            const response = await page.request.get('/schedule/2026/offline');
            expect(response.status()).toBe(401);
        });

    test('renders the offline schedule page with assigned shifts and emergency contact',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
                await seedIsolatedScheduleEvent(db, {
                    prefix: 'offline',
                    volunteerUserIds: [ kBootstrapVolunteer.userId ],
                });

            const shiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId: 1,
                    shiftCategoryId,
                    shiftName: 'Main Entrance',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tSchedule)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId,
                    shiftId,
                    scheduleTimeStart: eventStart.add({ hours: 2 }),
                    scheduleTimeEnd: eventStart.add({ hours: 4 }),
                    scheduleUpdatedBy: kBootstrapAdmin.userId,
                    scheduleUpdated: now,
                })
                .executeInsert();

            await signInVolunteer(page, kBootstrapVolunteer);

            const response = await page.goto(`/schedule/${eventSlug}/offline`);
            expect(response?.status()).toBe(200);
            expect(response?.headers()['content-type']).toContain('text/html');

            await expect(
                page.getByRole('heading', { level: 1, name: 'Your Schedule' }),
            ).toBeVisible();
            await expect(page.getByText('Offline', { exact: true })).toBeVisible();
            await expect(page.getByText('Main Entrance')).toBeVisible();

            const helpLink = page.getByRole('link', { name: 'Need help? Call Operations' });
            await expect(helpLink).toHaveAttribute('href', 'tel:+31600000000');

            const retryLink = page.getByRole('link', { name: 'Try reconnecting now' });
            await expect(retryLink).toHaveAttribute('href', `/schedule/${eventSlug}/schedule`);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
