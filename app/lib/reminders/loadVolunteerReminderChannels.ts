// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ReminderDeliveryChannel } from './ReminderChannels';
import type { ReminderRecipient } from './ReminderPublisher';
import { parseReminderChannel } from './ReminderChannels';
import db, { tUsers, tUsersSettings } from '@lib/database';

/**
 * User setting storing the volunteer's preferred schedule reminder delivery channel.
 */
const kReminderChannelSettingName = 'user-schedule-reminder-channel';

/**
 * Volunteer who has opted in to receive schedule reminders.
 */
export interface OptedInVolunteer extends ReminderRecipient {
    channel: ReminderDeliveryChannel;
}

/**
 * Resolves the filtered list of user IDs when either `onlyDryRunParticipants` or `userIds` is
 * specified. Returns `undefined` when no user ID filter is needed, or an empty array when the
 * intersection is empty.
 */
async function resolveAllowedUserIds(
    options?: { onlyDryRunParticipants?: boolean; userIds?: readonly number[] },
): Promise<number[] | undefined> {
    if (options?.userIds && !options.userIds.length)
        return [];

    if (!options?.onlyDryRunParticipants)
        return options?.userIds ? [ ...options.userIds ] : undefined;

    const dryRunUserIds = await db.selectFrom(tUsersSettings)
        .where(tUsersSettings.settingName.equals('user-schedule-dry-run-participant')
            .and(tUsersSettings.settingValue.equals('true')))
        .selectOneColumn(tUsersSettings.userId)
        .executeSelectMany();

    if (!options.userIds)
        return dryRunUserIds;

    const requestedSet = new Set(options.userIds);
    return dryRunUserIds.filter(userId => requestedSet.has(userId));
}

/**
 * Loads all volunteers who currently have `'user-schedule-reminder-channel'` set to an enabled
 * channel (`'email'`, `'sms'`, or `'whatsapp'`) in `tUsersSettings`. When `onlyDryRunParticipants`
 * is set, only accounts with `'user-schedule-dry-run-participant'` enabled are returned.
 */
export async function loadOptedInVolunteers(
    enabledChannels?: ReadonlySet<ReminderDeliveryChannel>,
    options?: { onlyDryRunParticipants?: boolean; userIds?: readonly number[] },
): Promise<Map<number, OptedInVolunteer>> {
    const allowedUserIds = await resolveAllowedUserIds(options);
    if (allowedUserIds && !allowedUserIds.length)
        return new Map();

    const rows = await db.selectFrom(tUsersSettings)
        .innerJoin(tUsers)
            .on(tUsers.userId.equals(tUsersSettings.userId))
        .where(tUsersSettings.settingName.equals(kReminderChannelSettingName)
            .and(tUsersSettings.settingValue.isNotNull())
            .and(tUsersSettings.userId.inIfValue(allowedUserIds)))
        .select({
            userId: tUsers.userId,
            shortName: tUsers.displayName.valueWhenNull(tUsers.firstName),
            emailAddress: tUsers.username,
            phoneNumber: tUsers.phoneNumber,
            rawValue: tUsersSettings.settingValue,
        })
        .executeSelectMany();

    const optedIn = new Map<number, OptedInVolunteer>();
    for (const row of rows) {
        const channel = parseReminderChannel(row.rawValue);
        if (!channel)
            continue;

        if (enabledChannels && !enabledChannels.has(channel))
            continue;

        optedIn.set(row.userId, {
            userId: row.userId,
            shortName: row.shortName,
            emailAddress: row.emailAddress ?? undefined,
            phoneNumber: row.phoneNumber ?? undefined,
            channel,
        });
    }

    return optedIn;
}

/**
 * Loads the opted-in reminder delivery channel for each user in `userIds`. Users who have not
 * opted in or whose setting is `'off'` / invalid are omitted from the returned map.
 */
export async function loadVolunteerReminderChannels(
    userIds: readonly number[],
): Promise<Map<number, ReminderDeliveryChannel>> {
    if (!userIds.length)
        return new Map();

    const rows = await db.selectFrom(tUsersSettings)
        .where(tUsersSettings.settingName.equals(kReminderChannelSettingName)
            .and(tUsersSettings.settingValue.isNotNull())
            .and(tUsersSettings.userId.in([ ...userIds ])))
        .select({
            userId: tUsersSettings.userId,
            rawValue: tUsersSettings.settingValue,
        })
        .executeSelectMany();

    const channels = new Map<number, ReminderDeliveryChannel>();
    for (const row of rows) {
        const channel = parseReminderChannel(row.rawValue);
        if (channel)
            channels.set(row.userId, channel);
    }

    return channels;
}
