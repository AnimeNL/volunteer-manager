// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { LogBuilder } from '@lib/log';
import { getStaticContent } from '@lib/Content';
import { readUserSetting, writeUserSetting } from '@lib/UserSettings';
import db, { tSubscriptions, tUsers } from '@lib/database';

/**
 * Static content path containing the SMS/RCS opt-out confirmation message.
 */
const kRcsOptOutContentPath = [ 'communication', 'rcs', 'opt-out' ];

/**
 * Messaging channel associated with an inbound Twilio message. SMS and RCS share the `'sms'`
 * channel in the Volunteer Manager, whereas WhatsApp uses `'whatsapp'`.
 */
type TwilioInboundChannel = 'sms' | 'whatsapp';

/**
 * Normalised representation of an inbound Twilio message.
 */
interface NormalisedInboundMessage {
    channel: TwilioInboundChannel;
    sender: string;
    message: string;
}

/**
 * Normalises the `From` and `Body` parameters received from a Twilio inbound webhook. Returns
 * `undefined` when no sender address is present.
 */
export function normaliseInboundMessage(
    body: URLSearchParams): NormalisedInboundMessage | undefined
{
    const rawFrom = body.get('From')?.trim();
    if (!rawFrom)
        return undefined;

    let channel: TwilioInboundChannel = 'sms';
    let rawSender = rawFrom;

    const prefixMatch = /^([a-z]+):(.*)$/i.exec(rawFrom);
    if (prefixMatch) {
        const prefix = prefixMatch[1].toLowerCase();
        if (prefix === 'whatsapp')
            channel = 'whatsapp';

        rawSender = prefixMatch[2];
    }

    const sender = rawSender.replace(/[\s-]+/g, '');
    if (!sender)
        return undefined;

    const message = (body.get('Body') ?? '').trim();
    return { channel, sender, message };
}

/**
 * Regular expression matching standard opt-out keywords at the start of an inbound message
 * (case-insensitive, whole word).
 */
const kOptOutKeywordPattern = /^(?:stop|unsubscribe|cancel|end|quit)\b/i;

/**
 * Returns whether the normalised inbound `message` is an opt-out request (equals or starts with
 * one of the recognised opt-out keywords, case-insensitive).
 */
export function isOptOutMessage(message: string): boolean {
    return kOptOutKeywordPattern.test(message);
}

/**
 * Loads the `"communication/rcs/opt-out"` static content entry for replying to an SMS/RCS opt-out
 * via TwiML. Records a log entry when a confirmation message is returned.
 */
async function getSmsOptOutConfirmation(
    recipient: string, targetUserId: number): Promise<string | undefined>
{
    const content = await getStaticContent(kRcsOptOutContentPath, { disableJsx: true });
    const message = content?.markdown.trim();
    if (!message)
        return undefined;

    LogBuilder.for('ReminderOptOut')
        .withInitiatorUser(targetUserId)
        .withAffectedUser(targetUserId)
        .record({
            channel: 'sms',
            recipient,
        });

    return message;
}

/**
 * Finds all active (activated, non-anonymized) user IDs whose phone number matches `sender`.
 */
async function findActiveUserIdsByPhoneNumber(sender: string): Promise<number[]> {
    return await db.selectFrom(tUsers)
        .where(tUsers.phoneNumber.replaceAll(' ', '').replaceAll('-', '').equals(sender))
            .and(tUsers.activated.equals(/* true= */ 1))
            .and(tUsers.anonymized.isNull())
        .selectOneColumn(tUsers.userId)
        .executeSelectMany();
}

/**
 * Removes all subscriptions and schedule reminders on `channel` for `userIds`. Returns a TwiML
 * reply message when an opt-out confirmation should be sent.
 */
async function unsubscribeUsersFromChannel(
    userIds: number[], sender: string, channel: TwilioInboundChannel): Promise<string | undefined>
{
    const channelColumn = channel === 'whatsapp'
        ? tSubscriptions.subscriptionChannelWhatsapp
        : tSubscriptions.subscriptionChannelSms;

    const removedSubscriptionsByUser = new Map<number, string[]>();

    await db.transaction(async tx => {
        const affectedSubscriptions = await tx.selectFrom(tSubscriptions)
            .where(tSubscriptions.subscriptionUserId.in(userIds))
                .and(channelColumn.equals(/* true= */ 1))
            .select({
                userId: tSubscriptions.subscriptionUserId,
                type: tSubscriptions.subscriptionType,
            })
            .executeSelectMany();

        if (!affectedSubscriptions.length)
            return;

        for (const subscription of affectedSubscriptions) {
            const list = removedSubscriptionsByUser.get(subscription.userId) ?? [];
            list.push(`${subscription.type} (${channel})`);
            removedSubscriptionsByUser.set(subscription.userId, list);
        }

        await tx.update(tSubscriptions)
            .set(channel === 'whatsapp'
                ? { subscriptionChannelWhatsapp: 0 }
                : { subscriptionChannelSms: 0 })
            .where(tSubscriptions.subscriptionUserId.in(userIds))
                .and(channelColumn.equals(/* true= */ 1))
            .executeUpdate();

        await tx.deleteFrom(tSubscriptions)
            .where(tSubscriptions.subscriptionUserId.in(userIds))
                .and(tSubscriptions.subscriptionChannelEmail.equals(0))
                .and(tSubscriptions.subscriptionChannelNotification.equals(0))
                .and(tSubscriptions.subscriptionChannelSms.equals(0))
                .and(tSubscriptions.subscriptionChannelWhatsapp.equals(0))
            .executeDelete();
    });

    const removedRemindersByUser = new Set<number>();
    if (channel === 'sms') {
        for (const userId of userIds) {
            const reminderChannel = await readUserSetting(userId, 'user-schedule-reminder-channel');
            if (reminderChannel === 'sms') {
                await writeUserSetting(userId, 'user-schedule-reminder-channel', undefined);
                removedRemindersByUser.add(userId);
            }
        }
    }

    let unsubscribedUserId: number | undefined;
    for (const userId of userIds) {
        const removed = [ ...(removedSubscriptionsByUser.get(userId) ?? []) ];
        if (removedRemindersByUser.has(userId))
            removed.push('Schedule reminders (sms)');

        if (!removed.length)
            continue;

        unsubscribedUserId ??= userId;

        LogBuilder.for('UpdateAccountSubscriptions')
            .withInitiatorUser(userId)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .record({
                added: [],
                updated: [],
                removed,
            });
    }

    if (channel === 'sms' && unsubscribedUserId !== undefined)
        return await getSmsOptOutConfirmation(sender, unsubscribedUserId);

    return undefined;
}

/**
 * Processes an authenticated inbound Twilio webhook payload. Returns an optional reply message to
 * include in the TwiML webhook response.
 */
export async function handleInboundMessage(body: URLSearchParams): Promise<string | undefined> {
    const inbound = normaliseInboundMessage(body);
    if (!inbound)
        return undefined;

    const userIds = await findActiveUserIdsByPhoneNumber(inbound.sender);
    if (!userIds.length)
        return undefined;

    if (isOptOutMessage(inbound.message))
        return await unsubscribeUsersFromChannel(userIds, inbound.sender, inbound.channel);

    // Only opt-out requests may apply across multiple accounts sharing a phone number.
    if (userIds.length > 1)
        return undefined;

    // TODO: Determine how to handle inbound messages from the recognised sender (`userIds[0]`)
    // that are not opt-out requests.
    return undefined;
}
