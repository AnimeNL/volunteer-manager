// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod/v4';

import type { ReminderChannel, ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import { LogBuilder } from '@lib/log';
import { SendSmsTask } from '@lib/scheduler/tasks/SendSmsTask';
import { executeServerAction } from '@lib/serverAction';
import { getReminderChannelLabel, isPhoneReminderChannel } from '@lib/reminders/ReminderChannels';
import { getSchedulePath } from '../lib/navigationTypes';
import { readRcsStaticMessage } from '@lib/reminders/readRcsStaticMessage';
import { readReminderSettings } from '@lib/reminders/ReminderSettings';
import { readSetting } from '@lib/Settings';
import { readUserSettings, writeUserSetting } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/access';
import db, { tUsers } from '@lib/database';

import { kReminderDeliveryChannels } from '@lib/reminders/ReminderChannels';

/**
 * Minimum interval between SMS welcome messages sent to the same volunteer (10 minutes).
 */
const kSmsWelcomeCooldownMs = 10 * 60 * 1000;

/**
 * Zod schema describing the data accepted by `updateReminderChannel`.
 */
const kUpdateReminderChannelData = z.object({
    channel: z.enum([ 'off', ...kReminderDeliveryChannels ]),
    event: z.string().nonempty(),
});

/**
 * Schedules the SMS/RCS welcome message for `userId` if no welcome message has been sent within
 * `kSmsWelcomeCooldownMs` and the `communication/rcs/opt-in` content entry is configured.
 */
async function maybeSendSmsWelcome(userId: number, phoneNumber: string): Promise<void> {
    const { 'user-schedule-reminder-sms-welcome-time': lastWelcomeTime } =
        await readUserSettings(
            userId,
            [ 'user-schedule-reminder-sms-welcome-time' ],
            /* disableFallback= */ true);

    const now = Date.now();
    if (lastWelcomeTime !== undefined && now - lastWelcomeTime < kSmsWelcomeCooldownMs)
        return;

    const [ body, configuredSourceUserId ] = await Promise.all([
        readRcsStaticMessage('opt-in'),
        readSetting('system-role-account-user-id'),
    ]);
    if (!body)
        return;

    const sourceUserId = configuredSourceUserId ?? 1;

    await Promise.all([
        writeUserSetting(userId, 'user-schedule-reminder-sms-welcome-time', now),
        SendSmsTask.Schedule({
            to: phoneNumber,
            message: body,
            attribution: {
                sourceUserId,
                targetUserId: userId,
            },
        }),
    ]);
}

/**
 * Loads the trimmed phone number for `userId`, or `undefined` when none is configured.
 */
async function loadUserPhoneNumber(userId: number): Promise<string | undefined> {
    const storedPhoneNumber = await db.selectFrom(tUsers)
        .where(tUsers.userId.equals(userId))
        .selectOneColumn(tUsers.phoneNumber)
        .executeSelectNoneOrOne();

    return storedPhoneNumber?.trim() || undefined;
}

/**
 * Server Action persisting or clearing the signed-in volunteer's preferred reminder delivery
 * channel (`'email'`, `'sms'`, or `'whatsapp'`, or `'off'` to opt out).
 */
export async function updateReminderChannel(event: string, channel: ReminderChannel) {
    return executeServerAction(
        { channel, event }, kUpdateReminderChannelData, async (data, props) =>
    {
        const [ { event }, { enabledChannels } ] = await Promise.all([
            requireScheduleAccess(props.authenticationContext, data.event),
            readReminderSettings(),
        ]);

        if (!enabledChannels.size)
            return { success: false, error: 'Reminders are currently disabled.' };

        if (data.channel !== 'off' && !enabledChannels.has(data.channel)) {
            return {
                success: false,
                error: `${getReminderChannelLabel(data.channel)} reminders are currently disabled.`,
            };
        }

        let phoneNumber: string | undefined;
        if (isPhoneReminderChannel(data.channel)) {
            phoneNumber = await loadUserPhoneNumber(props.user.id);
            if (!phoneNumber) {
                const channelLabel = getReminderChannelLabel(data.channel);
                return {
                    success: false,
                    error: `Add a phone number to your profile to enable ${channelLabel} reminders.`,
                };
            }
        }

        if (data.channel === 'email' && !props.user.username) {
            return {
                success: false,
                error: 'No e-mail address is associated with your account.',
            };
        }

        let previousChannel: ReminderDeliveryChannel | undefined;
        if (data.channel === 'off') {
            const { 'user-schedule-reminder-channel': storedChannel } = await readUserSettings(
                props.user.id, [ 'user-schedule-reminder-channel' ], /* disableFallback= */ true);

            previousChannel = storedChannel;
        }

        await writeUserSetting(
            props.user.id,
            'user-schedule-reminder-channel',
            data.channel === 'off' ? undefined : data.channel);

        if (data.channel === 'sms' && phoneNumber)
            after(() => maybeSendSmsWelcome(props.user.id, phoneNumber));

        if (data.channel !== 'off') {
            const recipient = data.channel === 'email' ? props.user.username! : phoneNumber!;
            LogBuilder.for('ReminderOptIn')
                .withInitiatorUser(props.user)
                .withAffectedUser(props.user)
                .record({
                    channel: data.channel,
                    recipient,
                });
        } else if (previousChannel) {
            const user = props.user;
            after(async () => {
                const recipient = previousChannel === 'email'
                    ? user.username
                    : await loadUserPhoneNumber(user.id);

                await LogBuilder.for('ReminderOptOut')
                    .withInitiatorUser(user)
                    .withAffectedUser(user)
                    .recordImmediately({
                        channel: previousChannel,
                        recipient: recipient ?? '',
                        suffix: '',
                    });
            });
        }

        revalidatePath(getSchedulePath(event.slug, '/schedule'));
        revalidatePath(getSchedulePath(event.slug, `/volunteers/${props.user.id}`));
        return { success: true };
    });
}
