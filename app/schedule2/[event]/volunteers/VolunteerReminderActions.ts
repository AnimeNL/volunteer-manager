// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { readSettings } from '@lib/Settings';
import { requireScheduleActionAccess } from '../lib/access';
import { writeUserSetting } from '@lib/UserSettings';
import db, { tUsers } from '@lib/database';

/**
 * Zod schema describing the data accepted by `updateReminderChannel`.
 */
const kUpdateReminderChannelData = z.object({
    channel: z.enum([ 'off', 'email', 'sms', 'whatsapp' ]),
    event: z.string().nonempty(),
});

/**
 * Zod schema describing the data accepted by `updateReminderExpanded`.
 */
const kUpdateReminderExpandedData = z.object({
    event: z.string().nonempty(),
    expanded: z.boolean(),
});

/**
 * Server Action persisting or clearing the signed-in volunteer's preferred reminder delivery
 * channel (`'email'`, `'sms'`, or `'whatsapp'`, or `'off'` to opt out).
 */
export async function updateReminderChannel(
    event: string, channel: 'off' | 'email' | 'sms' | 'whatsapp')
{
    return executeServerAction(
        { channel, event }, kUpdateReminderChannelData, async (data, props) =>
    {
        const { event } = await requireScheduleActionAccess(
            props.authenticationContext, data.event);

        const settings = await readSettings([
            'schedule-reminders-channel-email',
            'schedule-reminders-channel-sms',
            'schedule-reminders-channel-whatsapp',
        ]);

        const emailEnabled = !!settings['schedule-reminders-channel-email'];
        const smsEnabled = !!settings['schedule-reminders-channel-sms'];
        const whatsappEnabled = !!settings['schedule-reminders-channel-whatsapp'];

        if (!emailEnabled && !smsEnabled && !whatsappEnabled)
            return { success: false, error: 'Reminders are currently disabled.' };

        if (data.channel === 'email' && !emailEnabled)
            return { success: false, error: 'E-mail reminders are currently disabled.' };

        if (data.channel === 'sms' && !smsEnabled)
            return { success: false, error: 'SMS reminders are currently disabled.' };

        if (data.channel === 'whatsapp' && !whatsappEnabled)
            return { success: false, error: 'WhatsApp reminders are currently disabled.' };

        if (data.channel === 'sms' || data.channel === 'whatsapp') {
            const phoneNumber = await db.selectFrom(tUsers)
                .where(tUsers.userId.equals(props.user.id))
                .selectOneColumn(tUsers.phoneNumber)
                .executeSelectNoneOrOne();

            if (!phoneNumber?.trim()) {
                const channelLabel = data.channel === 'whatsapp' ? 'WhatsApp' : 'SMS';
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

        await writeUserSetting(
            props.user.id,
            'user-schedule-reminder-channel',
            data.channel === 'off' ? undefined : data.channel);

        revalidatePath(`/schedule2/${event.slug}/schedule`);
        revalidatePath(`/schedule2/${event.slug}/volunteers/${props.user.id}`);
        return { success: true };
    });
}

/**
 * Server Action persisting whether the Reminders card on the volunteer's schedule page is expanded.
 */
export async function updateReminderExpanded(event: string, expanded: boolean) {
    return executeServerAction(
        { event, expanded }, kUpdateReminderExpandedData, async (data, props) =>
    {
        await requireScheduleActionAccess(props.authenticationContext, data.event);
        await writeUserSetting(props.user.id, 'user-schedule-expand-reminders', data.expanded);

        return { success: true };
    });
}
