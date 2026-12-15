// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { type Settings, writeSettings } from '@lib/Settings';
import { type UserSettingsMap, clearUserSettings } from '@lib/UserSettings';
import { LogBuilder } from '@lib/log';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { requireAuthentication } from '@lib/auth';
import db, { tScheduleReminders, tUsersSettings } from '@lib/database';

import { kSettingsConfiguration } from './SettingConfiguration';

/**
 * User settings controlling dismissed tiles on the schedule overview page.
 */
const kScheduleOverviewTileSettings: (keyof UserSettingsMap)[] = [
    'user-schedule-hide-hotel-tile',
    'user-schedule-hide-ticket-tile',
];

/**
 * User setting controlling per-user opt-in to schedule dry-run mode.
 */
const kScheduleDryRunParticipantSetting = 'user-schedule-dry-run-participant' as const;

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

        if (typeof settings['schedule-dry-run-time-offset-seconds'] === 'number' &&
            Math.abs(settings['schedule-dry-run-time-offset-seconds']) <= 60)
        {
            settings['schedule-dry-run-time-offset-seconds'] = 0;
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
 * Server Action clearing all dismissed schedule overview tile user settings across all users.
 */
export async function resetScheduleOverviewTiles() {
    return executeServerAction({}, kNoDataRequired, async (_data, props) => {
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

/**
 * Server Action clearing dry-run participation opt-ins across all users and removing any future
 * reminder deduplication entries recorded for those participants during a dry run.
 */
export async function resetScheduleDryRunParticipants() {
    return executeServerAction({}, kNoDataRequired, async (_data, props) => {
        await requireAuthentication(props.authenticationContext, 'system.internals.settings');

        const participantIds = await db.selectFrom(tUsersSettings)
            .where(tUsersSettings.settingName.equals(kScheduleDryRunParticipantSetting))
            .selectOneColumn(tUsersSettings.userId)
            .executeSelectMany();

        if (participantIds.length > 0) {
            await db.deleteFrom(tScheduleReminders)
                .where(tScheduleReminders.userId.in(participantIds))
                    .and(tScheduleReminders.targetStartTime.greaterThan(
                        Temporal.Now.zonedDateTimeISO('UTC')))
                .executeDelete();
        }

        const clearedCount = await clearUserSettings([ kScheduleDryRunParticipantSetting ]);

        LogBuilder.for('UpdateSystemSettings')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                updated: [ kScheduleDryRunParticipantSetting ],
            });

        return { clearedCount, success: true };
    });
}
