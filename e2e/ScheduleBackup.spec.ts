// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import { bootstrapDatabase, kBootstrapAdmin, kBootstrapVolunteer } from './fixtures/Bootstrap';
import { tSchedule, tShifts } from '@lib/database';

test.describe('Schedule backup volunteering', () => {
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

    test('allows a volunteer to offer a 1-hour backup slot and cancel it from their schedule',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventId, eventSlug, shiftCategoryId } = await seedIsolatedScheduleEvent(db, {
                prefix: 'backup',
                volunteerUserIds: [ kBootstrapVolunteer.userId ],
            });

            await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId: 1,
                    shiftCategoryId,
                    shiftName: 'Backup Steward',
                    shiftExcitement: 0.5,
                })
                .executeInsert();

            // (1) Open the Open Shifts page from personal schedule and pick a 1-hour backup slot.
            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByRole('link', { name: 'Up for another shift?' }).click();
            await expect(page).toHaveURL(new RegExp(`/schedule/${eventSlug}/schedule/open$`));

            await page.getByRole('button', { name: 'Offer backup' }).click();
            const offerDialog = page.getByRole('dialog');
            await expect(
                offerDialog.getByText(
                    'Pick a 1-hour slot where extra backup cover would help most.'),
            ).toBeVisible();
            await expect(offerDialog.getByText('No cover').first()).toBeVisible();

            await offerDialog.getByRole('button', { name: 'Offer backup' }).click();

            // (2) Verify the new backup shift lands expanded on the volunteer's personal schedule.
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/schedule\\?shift=\\d+$`));
            await expect(page.getByText('Backup Steward')).toBeVisible();

            // (3) Cancel the self-offered backup slot and confirm the sole-cover warning.
            await page.getByRole('button', { name: 'Cancel' }).click();

            const cancelDialog = page.getByRole('dialog');
            await expect(cancelDialog.getByText('Cancel backup shift?')).toBeVisible();
            await expect(
                cancelDialog.getByText('only backup volunteer for this slot'),
            ).toBeVisible();
            await cancelDialog.getByRole('button', { name: 'Cancel backup' }).click();

            await expect(page.getByText('Backup Steward')).toHaveCount(0);
            await page.reload();
            await expect(page.getByText('Backup Steward')).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('shows an active backup volunteer on the team lead overview', async ({ page }) => {
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];
        attachErrorCollectors(page, pageErrors, consoleErrors);

        const { eventId, eventSlug, now, shiftCategoryId } = await seedIsolatedScheduleEvent(db, {
            eventDurationDays: 3,
            eventStartOffsetDays: -1,
            prefix: 'bkovw',
            volunteerUserIds: [ kBootstrapVolunteer.userId, kBootstrapAdmin.userId ],
        });

        const shiftId = await db.connection.insertInto(tShifts)
            .values({
                eventId,
                teamId: 1,
                shiftCategoryId,
                shiftName: 'Backup Steward',
                shiftExcitement: 0.5,
            })
            .returningLastInsertedId()
            .executeInsert();

        await db.connection.insertInto(tSchedule)
            .values({
                userId: kBootstrapVolunteer.userId,
                eventId,
                shiftId,
                scheduleTimeStart: now.subtract({ minutes: 10 }),
                scheduleTimeEnd: now.add({ minutes: 50 }),
                scheduleUpdatedBy: kBootstrapAdmin.userId,
                scheduleUpdated: now,
            })
            .executeInsert();

        await signInVolunteer(page, kBootstrapAdmin);
        await page.goto(`/schedule/${eventSlug}`);

        const backupCard = page.getByText('Available for backup');
        await expect(backupCard).toBeVisible();
        await expect(page.getByText(kBootstrapVolunteer.firstName)).toBeVisible();

        await backupCard.click();
        const volunteerLink = page.getByRole('link', {
            name: new RegExp(
                `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`),
        });
        await expect(volunteerLink).toHaveAttribute(
            'href', `/schedule/${eventSlug}/volunteers/${kBootstrapVolunteer.userId}`);

        expect(pageErrors).toEqual([]);
        expect(consoleErrors).toEqual([]);
    });
});
