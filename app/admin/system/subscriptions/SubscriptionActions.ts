// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod/v4';

import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import { LogBuilder } from '@lib/log';
import { Publish } from '@lib/subscriptions';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { getReminderChannelLabel, isPhoneReminderChannel } from '@lib/reminders/ReminderChannels';
import { getSubscriptionTypes } from './getSubscriptionTypes';
import { requireAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';
import db, { tSubscriptions, tUsers } from '@lib/database';

import { kReminderDeliveryChannels } from '@lib/reminders/ReminderChannels';
import { kSubscriptionType } from '@lib/subscriptions';

/**
 * Server action that will publish a test notification to all users who have subscribed to test
 * messages.
 */
export async function publishSubscriptionTest() {
    return executeServerAction({}, kNoDataRequired, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.integrations');

        await Publish({
            type: kSubscriptionType.Test,
            sourceUserId: props.user.id,
            message: {
                userId: props.user.id,
                name: props.user.nameOrFirstName,
            },
        });

        LogBuilder.for('PublishSubscriptionTest')
            .withInitiatorUser(props.user)
            .withSeverity('Debug')
            .record();
    });
}

/**
 * Subscription data is a key/value mapping of active subscriptions.
 */
const kUpdateSubscriptionsData = z.looseObject({ /* freeform */ });

/**
 * Server Action through which subscriptions can be updated. This action executes a diffing
 * operation to align the database with the submitted configuration. Subscriptions that are no
 * longer recognised (because they e.g. have been removed) will be silently removed.
 */
export async function updateSubscriptions(userId: number, formData: unknown) {
    return executeServerAction(formData, kUpdateSubscriptionsData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.subscriptions.management');

        const subscriptionTypes = await getSubscriptionTypes();

        const activeSubscriptions = await db.selectFrom(tSubscriptions)
            .where(tSubscriptions.subscriptionUserId.equals(userId))
            .select({
                id: tSubscriptions.subscriptionId,
                type: tSubscriptions.subscriptionType,
                typeId: tSubscriptions.subscriptionTypeId,
                channelEmail: tSubscriptions.subscriptionChannelEmail,
                channelSms: tSubscriptions.subscriptionChannelSms,
                channelWhatsapp: tSubscriptions.subscriptionChannelWhatsapp,
            })
            .executeSelectMany();

        const added: string[] = [];
        const updated: string[] = [];
        const removed: string[] = [];

        await db.transaction(async tx => {
            const consultedActiveSubscriptions: Set<number> = new Set();

            for (const subscriptionType of subscriptionTypes) {
                let channels: string[] = [ /* none */ ];
                if (Object.hasOwn(data, subscriptionType.id))
                    channels = data[subscriptionType.id] as string[];

                const email = channels.includes('email') ? 1 : 0;
                const sms = channels.includes('sms') ? 1 : 0;
                const whatsapp = channels.includes('whatsapp') ? 1 : 0;

                const existing = activeSubscriptions.find(subscription => {
                    return subscription.type === subscriptionType.type &&
                           subscription.typeId === (subscriptionType.typeId ?? undefined);
                });

                if (existing)
                    consultedActiveSubscriptions.add(existing.id);

                if (email === 0 && sms === 0 && whatsapp === 0) {
                    if (existing) {
                        await tx.deleteFrom(tSubscriptions)
                            .where(tSubscriptions.subscriptionId.equals(existing.id))
                            .executeDelete();

                        removed.push(subscriptionType.label);
                    }
                } else if (existing) {
                    if (existing.channelEmail !== email || existing.channelSms !== sms ||
                            existing.channelWhatsapp !== whatsapp)
                    {
                        await tx.update(tSubscriptions)
                            .set({
                                subscriptionChannelEmail: email,
                                subscriptionChannelSms: sms,
                                subscriptionChannelWhatsapp: whatsapp,
                            })
                            .where(tSubscriptions.subscriptionId.equals(existing.id))
                            .executeUpdate();

                        updated.push(subscriptionType.label);
                    }
                } else {
                    await tx.insertInto(tSubscriptions)
                        .set({
                            subscriptionUserId: userId,
                            subscriptionType: subscriptionType.type,
                            subscriptionTypeId: subscriptionType.typeId,
                            subscriptionChannelEmail: email,
                            subscriptionChannelNotification: 0,
                            subscriptionChannelSms: sms,
                            subscriptionChannelWhatsapp: whatsapp,
                        })
                        .executeInsert();

                    added.push(subscriptionType.label);
                }
            }

            for (const subscription of activeSubscriptions) {
                if (consultedActiveSubscriptions.has(subscription.id))
                    continue;

                await tx.deleteFrom(tSubscriptions)
                    .where(tSubscriptions.subscriptionId.equals(subscription.id))
                    .executeDelete();

                removed.push(subscription.type);
            }
        });

        LogBuilder.for('UpdateAccountSubscriptions')
            .withInitiatorUser(props.user)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .record({ added, updated, removed });

        return { success: true };
    });
}

/**
 * Volunteer candidate returned by `searchVolunteersForReminders`.
 */
export interface ReminderVolunteerCandidate {
    emailAddress?: string;
    id: number;
    name: string;
    phoneNumber?: string;
}

const kSearchVolunteersData = z.object({
    query: z.string(),
});

/**
 * Server Action searching active accounts so administrators can sign a volunteer up for schedule
 * reminders from the Subscriptions page.
 */
export async function searchVolunteersForReminders(query: string) {
    return executeServerAction({ query }, kSearchVolunteersData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.subscriptions.management');

        const trimmed = data.query.trim();
        const rows = await db.selectFrom(tUsers)
            .where(tUsers.anonymized.isNull())
                .and(tUsers.activated.equals(/* true= */ 1))
                .and(tUsers.name.containsInsensitiveIfValue(trimmed || undefined))
            .select({
                id: tUsers.userId,
                name: tUsers.name,
                emailAddress: tUsers.username,
                phoneNumber: tUsers.phoneNumber,
            })
            .orderBy(tUsers.name, 'asc')
            .limit(25)
            .executeSelectMany();

        const candidates: ReminderVolunteerCandidate[] = rows.map(row => ({
            id: row.id,
            name: row.name,
            emailAddress: row.emailAddress?.trim() || undefined,
            phoneNumber: row.phoneNumber?.trim() || undefined,
        }));

        return { success: true, candidates };
    });
}

const kSignUpVolunteerForRemindersData = z.object({
    channel: z.enum(kReminderDeliveryChannels),
    userId: z.number().int().positive(),
});

/**
 * Server Action enrolling a volunteer in schedule reminders via Email, SMS, or WhatsApp.
 */
export async function signUpVolunteerForReminders(
    userId: number, channel: ReminderDeliveryChannel)
{
    return executeServerAction(
        { channel, userId }, kSignUpVolunteerForRemindersData, async (data, props) =>
    {
        await requireAuthentication(props.authenticationContext, 'system.subscriptions.management');

        const account = await db.selectFrom(tUsers)
            .where(tUsers.userId.equals(data.userId))
                .and(tUsers.anonymized.isNull())
            .select({
                id: tUsers.userId,
                emailAddress: tUsers.username,
                phoneNumber: tUsers.phoneNumber,
            })
            .executeSelectNoneOrOne();

        if (!account)
            return { success: false, error: 'That volunteer account could not be found.' };

        if (isPhoneReminderChannel(data.channel) && !account.phoneNumber?.trim()) {
            const channelLabel = getReminderChannelLabel(data.channel);
            return {
                success: false,
                error:
                    `That volunteer does not have a phone number on file for ${channelLabel} ` +
                    'reminders.',
            };
        }

        if (data.channel === 'email' && !account.emailAddress?.trim()) {
            return {
                success: false,
                error: 'That volunteer does not have an e-mail address on file.',
            };
        }

        await writeUserSetting(data.userId, 'user-schedule-reminder-channel', data.channel);

        LogBuilder.for('UpdateAccountSubscriptions')
            .withInitiatorUser(props.user)
            .withAffectedUser(data.userId)
            .withSeverity('Warning')
            .record({
                added: [ `Schedule reminders (${data.channel})` ],
                updated: [],
                removed: [],
            });

        revalidatePath('/admin/system/subscriptions');
        return { success: true };
    });
}
