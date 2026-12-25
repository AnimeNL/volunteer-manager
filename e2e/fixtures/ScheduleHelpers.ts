// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import crypto from 'node:crypto';

import type { E2eDatabase } from './Database';
import {
    kEventAvailabilityStatus, kRegistrationStatus, tEnvironmentsEvents, tEvents, tEventsTeams,
    tShiftsCategories, tUsersEvents,
} from '@lib/database';

/**
 * Options accepted by `seedIsolatedScheduleEvent`.
 */
interface SeedIsolatedScheduleEventOptions {
    /** Duration of the seeded event in days (defaults to `2`). */
    eventDurationDays?: number;
    /** Offset from now until the event start time in days (defaults to `30`). */
    eventStartOffsetDays?: number;
    /** Optional festival ID linking programme areas, locations, and activities to the event. */
    festivalId?: number;
    /** Slug prefix combined with a random hex suffix to guarantee cache isolation. */
    prefix: string;
    /** Role ID granted to every accepted volunteer (defaults to `1`). */
    roleId?: number;
    /** Team ID enabled for the event and assigned to every volunteer (defaults to `1`). */
    teamId?: number;
    /** Volunteer user IDs granted accepted participation in the event. */
    volunteerUserIds: readonly number[];
}

/**
 * Seeds an isolated event, enabled team, portal publication window, accepted volunteer
 * participations, and a default shift category so each E2E test gets fresh permanent caches.
 */
export async function seedIsolatedScheduleEvent(
    db: E2eDatabase,
    options: SeedIsolatedScheduleEventOptions)
{
    const {
        eventDurationDays = 2,
        eventStartOffsetDays = 30,
        festivalId,
        prefix,
        roleId = 1,
        teamId = 1,
        volunteerUserIds,
    } = options;

    const connection = db.connection;
    const now = Temporal.Now.zonedDateTimeISO('UTC');
    const eventStart = now.add({ days: eventStartOffsetDays }).with({
        minute: 0,
        second: 0,
        millisecond: 0,
        microsecond: 0,
        nanosecond: 0,
    });
    const eventEnd = eventStart.add({ days: eventDurationDays });
    const eventSlug = `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
    if (eventSlug.length > 16)
        throw new Error(`Event slug "${eventSlug}" exceeds varchar(16) column limit.`);

    const eventId = await connection.insertInto(tEvents)
        .values({
            eventName: `AnimeCon 2026: ${eventSlug}`,
            eventShortName: 'AnimeCon 2026',
            eventSlug,
            eventStartTime: eventStart,
            eventEndTime: eventEnd,
            eventTimingPublished: true,
            eventAvailabilityStatus: kEventAvailabilityStatus.Available,
            eventFestivalId: festivalId,
            eventLocation: 'Broodfabriek, Rijswijk',
            eventTimezone: 'Europe/Amsterdam',
        })
        .returningLastInsertedId()
        .executeInsert();

    await connection.insertInto(tEventsTeams)
        .values({
            eventId,
            teamId,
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

    if (volunteerUserIds.length > 0) {
        await connection.insertInto(tUsersEvents)
            .values(volunteerUserIds.map(userId => ({
                userId,
                eventId,
                teamId,
                roleId,
                registrationStatus: kRegistrationStatus.Accepted,
            })))
            .executeInsert();
    }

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

    return { eventEnd, eventId, eventSlug, eventStart, now, shiftCategoryId };
}

/**
 * Signs a volunteer in through the landing-page authentication dialog.
 */
export async function signInVolunteer(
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

/**
 * Records uncaught page errors and console errors emitted by `page` for end-of-test assertions.
 */
export function attachErrorCollectors(
    page: Page, pageErrors: string[], consoleErrors: string[])
{
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error')
            consoleErrors.push(message.text());
    });
}
