// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Active delivery channels supported for schedule reminders.
 */
export const kReminderDeliveryChannels = [ 'email', 'sms', 'whatsapp' ] as const;

/**
 * Delivery channel supported for schedule reminders.
 */
export type ReminderDeliveryChannel = (typeof kReminderDeliveryChannels)[number];

/**
 * Reminder channel preference selectable by a volunteer, including `'off'` to opt out.
 */
export type ReminderChannel = 'off' | ReminderDeliveryChannel;

/**
 * Returns whether `value` is a recognised active reminder delivery channel.
 */
export function isReminderDeliveryChannel(value: unknown): value is ReminderDeliveryChannel {
    return value === 'email' || value === 'sms' || value === 'whatsapp';
}

/**
 * Parses a JSON-encoded `user-schedule-reminder-channel` setting value into a valid delivery
 * channel, or returns `undefined` when unset or invalid.
 */
export function parseReminderChannel(
    raw: string | null | undefined): ReminderDeliveryChannel | undefined
{
    if (!raw)
        return undefined;

    try {
        const parsed: unknown = JSON.parse(raw);
        return isReminderDeliveryChannel(parsed) ? parsed : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Returns whether `channel` delivers reminders via a phone number rather than an e-mail address.
 */
export function isPhoneReminderChannel(channel: ReminderChannel): boolean {
    return channel === 'sms' || channel === 'whatsapp';
}

/**
 * Human-readable label for a reminder delivery channel.
 */
export function getReminderChannelLabel(channel: ReminderChannel): string {
    switch (channel) {
        case 'email':
            return 'E-mail';
        case 'sms':
            return 'SMS';
        case 'whatsapp':
            return 'WhatsApp';
        case 'off':
            return 'Off';
    }
}
