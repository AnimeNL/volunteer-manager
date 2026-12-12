// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { type Settings, writeSettings } from '@lib/Settings';
import { type UserSettingsMap, clearUserSettings } from '@lib/UserSettings';
import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { requireAuthentication } from '@lib/auth';

import { kSettingsConfiguration } from './SettingConfiguration';

/**
 * User settings controlling dismissed tiles on the schedule overview page.
 */
const kScheduleOverviewTileSettings: (keyof UserSettingsMap)[] = [
    'user-schedule-hide-hotel-tile',
    'user-schedule-hide-ticket-tile',
];

/**
 * Server Action schema for updating system settings, derived from `kSettingsConfiguration`.
 */
const kUpdateSettingsData = z.object(Object.fromEntries(
    Object.values(kSettingsConfiguration).flatMap(section =>
        section.settings.map(({ setting, type }) => [
            setting,
            type === 'boolean' ? z.boolean().optional() :
            type === 'number' ? z.coerce.number().optional() :
                z.string().optional(),
        ]))));

/**
 * Server Action through which system settings can be updated.
 */
export async function updateSettings(formData: unknown) {
    return executeServerAction(formData, kUpdateSettingsData, async (data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.internals.settings');

        const settings: Partial<Settings> = {};
        for (const [ setting, value ] of Object.entries(data)) {
            if (value !== undefined)
                Object.assign(settings, { [setting]: value });
        }

        if (typeof settings['display-time-offset-seconds'] === 'number' &&
            Math.abs(settings['display-time-offset-seconds']) <= 60)
        {
            settings['display-time-offset-seconds'] = 0;
        }

        await writeSettings(settings);

        LogBuilder.for('UpdateSystemSettings')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                updated: Object.keys(settings),
            });

        return { success: true };
    });
}

/**
 * Server Action schema for resetting dismissed schedule overview tiles across all users.
 */
const kResetScheduleOverviewTilesData = z.object({ /* no parameters */ });

/**
 * Server Action clearing all dismissed schedule overview tile user settings across all users.
 */
export async function resetScheduleOverviewTiles() {
    return executeServerAction({}, kResetScheduleOverviewTilesData, async (_data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.internals.settings');

        const clearedCount = await clearUserSettings(kScheduleOverviewTileSettings);

        LogBuilder.for('UpdateSystemSettings')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                updated: kScheduleOverviewTileSettings,
            });

        return { clearedCount, success: true };
    });
}
