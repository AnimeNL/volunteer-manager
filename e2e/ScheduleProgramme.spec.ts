// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import { bootstrapDatabase, kBootstrapAdmin, kBootstrapVolunteer } from './fixtures/Bootstrap';
import {
    kActivityType, tActivities, tActivitiesAreas, tActivitiesLocations, tActivitiesTimeslots,
    tSchedule, tShifts, tUsersEventsFavourites,
} from '@lib/database';

test.describe('Schedule programme, reminders, and calendar feed', () => {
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

    test('browses programme, areas, hidden warning, and favourites an event onto Schedule and Offline',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const festivalId = 9101;
            const { eventSlug, now } = await seedIsolatedScheduleEvent(db, {
                eventDurationDays: 3,
                eventStartOffsetDays: -1,
                festivalId,
                prefix: 'prog',
                volunteerUserIds: [ kBootstrapVolunteer.userId ],
            });

            await db.connection.insertInto(tActivitiesAreas)
                .values({
                    areaId: 9101,
                    areaFestivalId: festivalId,
                    areaType: 'Program',
                    areaName: 'Main Stage Hall',
                    areaCreated: now,
                    areaUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tActivitiesLocations)
                .values({
                    locationId: 9201,
                    locationFestivalId: festivalId,
                    locationType: 'Program',
                    locationName: 'Main Theatre',
                    locationAreaId: 9101,
                    locationCreated: now,
                    locationUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tActivities)
                .values([
                    {
                        activityId: 9301,
                        activityFestivalId: festivalId,
                        activityType: kActivityType.Program,
                        activityTitle: 'Cosplay Competition',
                        activityHelpNeeded: false,
                        activityTypeAdultsOnly: false,
                        activityVisible: true,
                        activityCreated: now,
                        activityUpdated: now,
                    },
                    {
                        activityId: 9302,
                        activityFestivalId: festivalId,
                        activityType: kActivityType.Program,
                        activityTitle: 'VIP Tech Rehearsal',
                        activityHelpNeeded: false,
                        activityTypeAdultsOnly: false,
                        activityVisible: false,
                        activityCreated: now,
                        activityUpdated: now,
                    },
                ])
                .executeInsert();

            await db.connection.insertInto(tActivitiesTimeslots)
                .values([
                    {
                        activityId: 9301,
                        timeslotId: 9401,
                        timeslotType: 'Program',
                        timeslotStartTime: now.subtract({ minutes: 15 }),
                        timeslotEndTime: now.add({ minutes: 45 }),
                        timeslotLocationId: 9201,
                        timeslotCreated: now,
                        timeslotUpdated: now,
                    },
                    {
                        activityId: 9302,
                        timeslotId: 9402,
                        timeslotType: 'Program',
                        timeslotStartTime: now.add({ hours: 2 }),
                        timeslotEndTime: now.add({ hours: 3 }),
                        timeslotLocationId: 9201,
                        timeslotCreated: now,
                        timeslotUpdated: now,
                    },
                ])
                .executeInsert();

            // (1) Browse Events -> Program and Areas, then open the live event.
            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${eventSlug}/areas`);
            await expect(page.getByText('Cosplay Competition')).toBeVisible();

            await page.getByRole('radio', { name: 'Areas' }).click();
            await expect(
                page.getByRole('link', { name: /Main Stage Hall Main Theatre/ }),
            ).toBeVisible();
            await expect(page.locator('main').getByText('Happening now')).not.toBeVisible();

            await page.getByRole('radio', { name: 'Program' }).click();
            await page.getByText('Cosplay Competition').click();

            // (2) Add the event to favourites.
            await expect(page).toHaveURL(new RegExp(`/schedule/${eventSlug}/events/9301$`));
            await page.getByRole('button', { name: 'Add to favourites' }).click();
            const removeFavouriteButton =
                page.getByRole('button', { name: 'Remove from favourites' });
            await expect(removeFavouriteButton).toBeVisible();
            await expect(removeFavouriteButton).toHaveAttribute('aria-pressed', 'true');

            // (3) Confirm hidden activities display the visibility warning in Details.
            await page.goto(`/schedule/${eventSlug}/events/9302`);
            await expect(page.getByText('Don’t share with visitors')).toBeVisible();
            await expect(page.getByText('Hidden', { exact: true })).toBeVisible();

            // (4) Confirm the favourited event appears on both Schedule and Offline snapshot.
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await expect(page.getByText('Cosplay Competition')).toBeVisible();

            const offlineResponse = await page.goto(`/schedule/${eventSlug}/offline`);
            expect(offlineResponse?.status()).toBe(200);
            await expect(page.getByText('Cosplay Competition')).toBeVisible();

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('toggles shift reminders and serves a valid signed ICS feed respecting favourites',
        async ({ context, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            await context.grantPermissions([ 'clipboard-read', 'clipboard-write' ]);

            const festivalId = 9102;
            const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
                await seedIsolatedScheduleEvent(db, {
                    festivalId,
                    prefix: 'ics',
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

            await db.connection.insertInto(tActivitiesAreas)
                .values({
                    areaId: 9102,
                    areaFestivalId: festivalId,
                    areaType: 'Program',
                    areaName: 'Main Stage Hall',
                    areaCreated: now,
                    areaUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tActivitiesLocations)
                .values({
                    locationId: 9202,
                    locationFestivalId: festivalId,
                    locationType: 'Program',
                    locationName: 'Main Theatre',
                    locationAreaId: 9102,
                    locationCreated: now,
                    locationUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tActivities)
                .values({
                    activityId: 9311,
                    activityFestivalId: festivalId,
                    activityType: kActivityType.Program,
                    activityTitle: 'Opening Ceremony',
                    activityHelpNeeded: false,
                    activityTypeAdultsOnly: false,
                    activityVisible: true,
                    activityCreated: now,
                    activityUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tActivitiesTimeslots)
                .values({
                    activityId: 9311,
                    timeslotId: 9411,
                    timeslotType: 'Program',
                    timeslotStartTime: eventStart.add({ hours: 5 }),
                    timeslotEndTime: eventStart.add({ hours: 6 }),
                    timeslotLocationId: 9202,
                    timeslotCreated: now,
                    timeslotUpdated: now,
                })
                .executeInsert();

            await db.connection.insertInto(tUsersEventsFavourites)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId,
                    activityId: 9311,
                })
                .executeInsert();

            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${eventSlug}/schedule`);

            // (1) Toggle shift reminders from Off -> E-mail, verify persistence, then restore Off
            // so the permanent UserSettings cache stays clean for subsequent tests.
            await page.getByRole('button', { name: 'Reminders: Off' }).click();
            await page.getByRole('menuitem', { name: 'E-mail' }).click();
            const emailRemindersButton = page.getByRole('button', { name: 'Reminders: E-mail' });
            await expect(emailRemindersButton).toBeVisible();
            await expect(emailRemindersButton).toBeEnabled();

            await page.reload();
            await expect(emailRemindersButton).toBeVisible();

            await emailRemindersButton.click();
            await page.getByRole('menuitem', { name: 'Off' }).click();
            const offRemindersButton = page.getByRole('button', { name: 'Reminders: Off' });
            await expect(offRemindersButton).toBeVisible();
            await expect(offRemindersButton).toBeEnabled();

            // (2) Copy the signed ICS subscription URL and verify both with/without favourites.
            await page.getByRole('button', { name: 'Subscribe to calendar' }).click();
            await page.getByRole('menuitem', { name: 'Copy subscription URL' }).click();

            const icsWithFavUrl = await page.evaluate(() => navigator.clipboard.readText());
            expect(icsWithFavUrl).toMatch(
                new RegExp(
                    `/schedule/${eventSlug}/ics\\?u=${kBootstrapVolunteer.userId}` +
                    '&t=[A-Za-z0-9_-]+&f=1$'));

            const favResponse = await page.request.get(icsWithFavUrl);
            expect(favResponse.status()).toBe(200);
            expect(favResponse.headers()['content-type']).toContain('text/calendar');
            const favBody = await favResponse.text();
            expect(favBody).toContain('BEGIN:VCALENDAR');
            expect(favBody).toContain('SUMMARY:Main Entrance');
            expect(favBody).toContain('SUMMARY:Opening Ceremony');

            const shiftsOnlyResponse = await page.request.get(icsWithFavUrl.replace('&f=1', ''));
            expect(shiftsOnlyResponse.status()).toBe(200);
            const shiftsOnlyBody = await shiftsOnlyResponse.text();
            expect(shiftsOnlyBody).toContain('SUMMARY:Main Entrance');
            expect(shiftsOnlyBody).not.toContain('SUMMARY:Opening Ceremony');

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
