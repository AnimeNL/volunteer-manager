// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReminderDeliveryChannel } from './ReminderChannels';
import { type Settings, readSettings } from '@lib/Settings';

/**
 * Default lead time in minutes when `schedule-reminders-lead-minutes` is unset or invalid.
 */
const kDefaultLeadMinutes = 30;

/**
 * System setting keys controlling reminder channels, scope, and lead time.
 */
export const kReminderSettingsKeys = [
    'schedule-reminders-channel-email',
    'schedule-reminders-channel-sms',
    'schedule-reminders-channel-whatsapp',
    'schedule-reminders-include-favourites',
    'schedule-reminders-lead-minutes',
] as const;

type ReminderSettingsKey = (typeof kReminderSettingsKeys)[number];

/**
 * Resolved global schedule reminder configuration.
 */
export interface ReminderSettings {
    emailEnabled: boolean;
    enabledChannels: Set<ReminderDeliveryChannel>;
    includeFavourites: boolean;
    leadMinutes: number;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
}

/**
 * Resolves raw system settings into a normalised `ReminderSettings` object.
 */
export function resolveReminderSettings(
    settings: Partial<Pick<Settings, ReminderSettingsKey>>): ReminderSettings
{
    const emailEnabled = !!settings['schedule-reminders-channel-email'];
    const smsEnabled = !!settings['schedule-reminders-channel-sms'];
    const whatsappEnabled = !!settings['schedule-reminders-channel-whatsapp'];

    const enabledChannels = new Set<ReminderDeliveryChannel>();
    if (emailEnabled)
        enabledChannels.add('email');
    if (smsEnabled)
        enabledChannels.add('sms');
    if (whatsappEnabled)
        enabledChannels.add('whatsapp');

    const configuredLeadMinutes = settings['schedule-reminders-lead-minutes'];
    const leadMinutes = configuredLeadMinutes && configuredLeadMinutes > 0
        ? configuredLeadMinutes
        : kDefaultLeadMinutes;

    return {
        emailEnabled,
        enabledChannels,
        includeFavourites: !!settings['schedule-reminders-include-favourites'],
        leadMinutes,
        smsEnabled,
        whatsappEnabled,
    };
}

/**
 * Reads and resolves the global schedule reminder settings.
 */
export async function readReminderSettings(): Promise<ReminderSettings> {
    const settings = await readSettings([ ...kReminderSettingsKeys ]);
    return resolveReminderSettings(settings);
}
