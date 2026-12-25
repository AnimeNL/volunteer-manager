// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { expect, test } from '@playwright/test';
import crypto from 'node:crypto';

import { E2eDatabase } from './fixtures/Database';
import {
    attachErrorCollectors, seedIsolatedScheduleEvent, signInVolunteer,
} from './fixtures/ScheduleHelpers';
import {
    bootstrapDatabase, kBootstrapAdmin, kBootstrapSecondVolunteer, kBootstrapVolunteer,
} from './fixtures/Bootstrap';
import {
    kSubscriptionType, tSchedule, tShifts, tSubscriptions, tTeams, tTeamsRoles,
} from '@lib/database';

/**
 * Seeds a fresh team with lead approval required for shift offers so tests do not mutate the
 * baseline `stewards` team cached in memory.
 */
async function seedApprovalTeam(db: E2eDatabase): Promise<number> {
    const teamSlug = `appr-${crypto.randomBytes(4).toString('hex')}`;
    const teamId = await db.connection.insertInto(tTeams)
        .values({
            teamSlug,
            teamName: 'Steward',
            teamPlural: 'Stewards',
            teamTitle: 'Stewards',
            teamDescription: 'Approval-gated stewards team for E2E tests.',
            teamEnvironment: 'stewards.team',
            teamEnvironmentId: 1,
            teamInviteKey: `e2e-${teamSlug}`,
            teamEmailAccountId: 0,
            teamFlagEnableScheduling: true,
            teamFlagEnableShiftSwaps: true,
            teamFlagShiftOfferApproval: true,
            teamColourLightTheme: '#1b5e20',
            teamColourDarkTheme: '#4caf50',
        })
        .returningLastInsertedId()
        .executeInsert();

    await db.connection.insertInto(tTeamsRoles)
        .values({
            teamId,
            roleId: 1,
            roleDefault: true,
        })
        .executeInsert();

    return teamId;
}

/**
 * Subscribes the seeded admin account to shift-offer notifications for `teamId` so the Overview
 * review card renders for that team.
 */
async function subscribeLeadToShiftOffers(db: E2eDatabase, teamId: number): Promise<void> {
    await db.connection.insertInto(tSubscriptions)
        .values({
            subscriptionUserId: kBootstrapAdmin.userId,
            subscriptionType: kSubscriptionType.ShiftOffer,
            subscriptionTypeId: teamId,
            subscriptionChannelEmail: true,
            subscriptionChannelNotification: false,
            subscriptionChannelSms: false,
            subscriptionChannelWhatsapp: false,
        })
        .executeInsert();
}

test.describe('Schedule shift offers and open shifts', () => {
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

    test('offers a shift for lead approval, approves in-portal on Overview, and lets a teammate claim it',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const teamId = await seedApprovalTeam(db);
            await subscribeLeadToShiftOffers(db, teamId);

            const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
                await seedIsolatedScheduleEvent(db, {
                    prefix: 'offer',
                    teamId,
                    volunteerUserIds: [
                        kBootstrapVolunteer.userId,
                        kBootstrapSecondVolunteer.userId,
                        kBootstrapAdmin.userId,
                    ],
                });

            const shiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId,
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

            // (1) Bob offers his future shift; team requires lead approval.
            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${eventSlug}/schedule`);
            await page.getByText('Main Entrance').click();
            await page.getByRole('link', { name: 'Offer' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/schedule/offer/\\d+$`));
            await page.getByRole('button', { name: 'Offer' }).click();

            const offerDialog = page.getByRole('dialog');
            await expect(offerDialog.getByText('Offer this shift?')).toBeVisible();
            await offerDialog.getByRole('button', { name: 'Offer shift' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${eventSlug}/schedule\\?shift=\\d+$`));
            await expect(page.getByText('Waiting for lead approval')).toBeVisible();

            // (2) Carol reviews and approves the shift offer directly on Overview.
            const leadContext = await browser.newContext();
            try {
                const leadPage = await leadContext.newPage();
                attachErrorCollectors(leadPage, pageErrors, consoleErrors);

                await signInVolunteer(leadPage, kBootstrapAdmin);
                await leadPage.goto(`/schedule/${eventSlug}`);

                const offersCard = leadPage.getByText('1 shift offer needs review');
                await expect(offersCard).toBeVisible();
                await offersCard.click();

                await leadPage.getByText(
                    `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`).click();

                const reviewDialog = leadPage.getByRole('dialog');
                await expect(reviewDialog.getByText('Review shift offer')).toBeVisible();
                await reviewDialog.getByRole('button', { name: 'Approve' }).click();
                await expect(offersCard).toHaveCount(0);
            } finally {
                await leadContext.close();
            }

            // (3) Alice sees the open shift badge, claims it, and receives it on her schedule.
            const teammateContext = await browser.newContext();
            try {
                const teammatePage = await teammateContext.newPage();
                attachErrorCollectors(teammatePage, pageErrors, consoleErrors);

                await signInVolunteer(teammatePage, kBootstrapSecondVolunteer);
                await teammatePage.goto(`/schedule/${eventSlug}/schedule`);

                const openShiftsLink = teammatePage.getByRole('link', {
                    name: /Up for another shift\?/,
                });
                await expect(openShiftsLink).toContainText('1 open');
                await openShiftsLink.click();

                await expect(teammatePage).toHaveURL(
                    new RegExp(`/schedule/${eventSlug}/schedule/open$`));
                await expect(teammatePage.getByText('Main Entrance')).toBeVisible();

                await teammatePage.getByRole('button', { name: 'Claim' }).click();
                const claimDialog = teammatePage.getByRole('dialog');
                await expect(claimDialog.getByText('Claim this shift?')).toBeVisible();
                await claimDialog.getByRole('button', { name: 'Claim shift' }).click();
                await expect(claimDialog).not.toBeVisible();
                await expect(teammatePage).toHaveURL(
                    new RegExp(`/schedule/${eventSlug}/schedule\\?shift=\\d+$`));
                await expect(teammatePage.getByText('Main Entrance')).toBeVisible();
            } finally {
                await teammateContext.close();
            }

            // (4) Bob reloads and confirms the shift has moved off his schedule.
            await page.reload();
            await expect(page.getByText('Main Entrance')).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('allows a lead to decline a shift offer in-portal on Overview',
        async ({ browser, page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const teamId = await seedApprovalTeam(db);
            await subscribeLeadToShiftOffers(db, teamId);

            const approvalEvent = await seedIsolatedScheduleEvent(db, {
                prefix: 'decl',
                teamId,
                volunteerUserIds: [ kBootstrapVolunteer.userId, kBootstrapAdmin.userId ],
            });

            const mainShiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId: approvalEvent.eventId,
                    teamId,
                    shiftCategoryId: approvalEvent.shiftCategoryId,
                    shiftName: 'Main Entrance',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tSchedule)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId: approvalEvent.eventId,
                    shiftId: mainShiftId,
                    scheduleTimeStart: approvalEvent.eventStart.add({ hours: 2 }),
                    scheduleTimeEnd: approvalEvent.eventStart.add({ hours: 4 }),
                    scheduleUpdatedBy: kBootstrapAdmin.userId,
                    scheduleUpdated: approvalEvent.now,
                })
                .executeInsert();

            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${approvalEvent.eventSlug}/schedule`);
            await page.getByText('Main Entrance').click();
            await page.getByRole('link', { name: 'Offer' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${approvalEvent.eventSlug}/schedule/offer/\\d+$`));
            await page.getByRole('button', { name: 'Offer' }).click();
            await page.getByRole('dialog').getByRole('button', { name: 'Offer shift' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${approvalEvent.eventSlug}/schedule\\?shift=\\d+$`));
            await expect(page.getByText('Waiting for lead approval')).toBeVisible();

            const leadContext = await browser.newContext();
            try {
                const leadPage = await leadContext.newPage();
                attachErrorCollectors(leadPage, pageErrors, consoleErrors);

                await signInVolunteer(leadPage, kBootstrapAdmin);
                await leadPage.goto(`/schedule/${approvalEvent.eventSlug}`);

                await leadPage.getByText('1 shift offer needs review').click();
                await leadPage.getByText(
                    `${kBootstrapVolunteer.firstName} ${kBootstrapVolunteer.lastName}`).click();
                await leadPage.getByRole('dialog').getByRole('button', { name: 'Decline' }).click();
                await expect(leadPage.getByText('1 shift offer needs review')).toHaveCount(0);
            } finally {
                await leadContext.close();
            }

            await page.reload();
            await expect(page.getByText('Main Entrance')).toBeVisible();
            await expect(page.getByText('Waiting for lead approval')).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('opens a shift immediately on a direct-open team and lets the volunteer cancel it',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const directEvent = await seedIsolatedScheduleEvent(db, {
                prefix: 'open',
                volunteerUserIds: [ kBootstrapVolunteer.userId ],
            });

            const bagShiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId: directEvent.eventId,
                    teamId: 1,
                    shiftCategoryId: directEvent.shiftCategoryId,
                    shiftName: 'Bag Check',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tSchedule)
                .values({
                    userId: kBootstrapVolunteer.userId,
                    eventId: directEvent.eventId,
                    shiftId: bagShiftId,
                    scheduleTimeStart: directEvent.eventStart.add({ hours: 6 }),
                    scheduleTimeEnd: directEvent.eventStart.add({ hours: 8 }),
                    scheduleUpdatedBy: kBootstrapAdmin.userId,
                    scheduleUpdated: directEvent.now,
                })
                .executeInsert();

            await signInVolunteer(page, kBootstrapVolunteer);
            await page.goto(`/schedule/${directEvent.eventSlug}/schedule`);
            await page.getByText('Bag Check').click();
            await page.getByRole('link', { name: 'Offer' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${directEvent.eventSlug}/schedule/offer/\\d+$`));
            await page.getByRole('button', { name: 'Offer' }).click();
            await page.getByRole('dialog').getByRole('button', { name: 'Offer shift' }).click();
            await expect(page).toHaveURL(
                new RegExp(`/schedule/${directEvent.eventSlug}/schedule\\?shift=\\d+$`));
            await expect(page.getByText('Open for cover', { exact: true })).toBeVisible();

            await page.getByRole('button', { name: 'Cancel' }).click();
            await expect(page.getByText('Open for cover', { exact: true })).toHaveCount(0);
            await page.reload();
            await expect(page.getByText('Bag Check')).toBeVisible();
            await expect(page.getByText('Open for cover', { exact: true })).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });

    test('blocks claiming an open shift that clashes with the volunteer schedule',
        async ({ page }) => {
            const pageErrors: string[] = [];
            const consoleErrors: string[] = [];
            attachErrorCollectors(page, pageErrors, consoleErrors);

            const { eventId, eventSlug, eventStart, now, shiftCategoryId } =
                await seedIsolatedScheduleEvent(db, {
                    prefix: 'clash',
                    volunteerUserIds: [
                        kBootstrapVolunteer.userId,
                        kBootstrapSecondVolunteer.userId,
                    ],
                });

            const entranceShiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId: 1,
                    shiftCategoryId,
                    shiftName: 'Main Entrance',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            const infoShiftId = await db.connection.insertInto(tShifts)
                .values({
                    eventId,
                    teamId: 1,
                    shiftCategoryId,
                    shiftName: 'Info Desk',
                    shiftExcitement: 0.5,
                })
                .returningLastInsertedId()
                .executeInsert();

            await db.connection.insertInto(tSchedule)
                .values([
                    {
                        userId: kBootstrapVolunteer.userId,
                        eventId,
                        shiftId: entranceShiftId,
                        scheduleAvailable: true,
                        scheduleTimeStart: eventStart.add({ hours: 2 }),
                        scheduleTimeEnd: eventStart.add({ hours: 4 }),
                        scheduleUpdatedBy: kBootstrapAdmin.userId,
                        scheduleUpdated: now,
                    },
                    {
                        userId: kBootstrapSecondVolunteer.userId,
                        eventId,
                        shiftId: infoShiftId,
                        scheduleAvailable: false,
                        scheduleTimeStart: eventStart.add({ hours: 3 }),
                        scheduleTimeEnd: eventStart.add({ hours: 5 }),
                        scheduleUpdatedBy: kBootstrapAdmin.userId,
                        scheduleUpdated: now,
                    },
                ])
                .executeInsert();

            await signInVolunteer(page, kBootstrapSecondVolunteer);
            await page.goto(`/schedule/${eventSlug}/schedule/open`);

            await expect(page.getByText('None available to claim')).toBeVisible();
            await expect(page.getByText('Main Entrance')).toBeVisible();
            await expect(page.getByText(/Clashes with Info Desk/)).toBeVisible();
            await expect(page.getByRole('button', { name: 'Claim' })).toHaveCount(0);

            expect(pageErrors).toEqual([]);
            expect(consoleErrors).toEqual([]);
        });
});
