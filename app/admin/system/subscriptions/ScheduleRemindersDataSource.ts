// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { createDataSource, withRowModel } from '@app/admin/components/DataTable';
import { requireAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';
import db, { tScheduleReminders, tUsers, tUsersSettings } from '@lib/database';

/**
 * Data source backing the volunteer schedule reminders `<DataTable>` on the Subscriptions page.
 * Lists opted-in volunteers, supports inline channel updates (`email` / `sms`), and allows admins
 * to opt volunteers out.
 */
export const scheduleRemindersDataSource = createDataSource(
    'admin/system/subscriptions/reminders',
    withRowModel({
        /**
         * Unique ID of the volunteer (`users.user_id`).
         */
        id: z.number(),

        /**
         * Full name of the volunteer.
         */
        name: z.string(),

        /**
         * Selected reminder delivery channel.
         */
        channel: z.enum([ 'email', 'sms' ]),

        /**
         * Contact address used for the selected channel (e-mail address or phone number).
         */
        destination: z.string(),

        /**
         * Total number of schedule reminders dispatched to this volunteer.
         */
        sentCount: z.number(),
    }),
    {
        async authorize(_operation, props) {
            await requireAuthentication(
                props.authenticationContext, 'system.subscriptions.management');
        },

        async list(params) {
            const remindersJoin = tScheduleReminders.forUseInLeftJoin();

            const rawRows = await db.selectFrom(tUsersSettings)
                .innerJoin(tUsers)
                    .on(tUsers.userId.equals(tUsersSettings.userId))
                        .and(tUsers.anonymized.isNull())
                .leftJoin(remindersJoin)
                    .on(remindersJoin.userId.equals(tUsers.userId))
                .where(tUsersSettings.settingName.equals('user-schedule-reminder-channel'))
                    .and(tUsersSettings.settingValue.isNotNull())
                .select({
                    id: tUsers.userId,
                    name: tUsers.name,
                    emailAddress: tUsers.username,
                    phoneNumber: tUsers.phoneNumber,
                    rawChannel: tUsersSettings.settingValue,
                    sentCount: db.count(remindersJoin.reminderId),
                })
                .groupBy(
                    tUsers.userId,
                    tUsers.name,
                    tUsers.username,
                    tUsers.phoneNumber,
                    tUsersSettings.settingValue)
                .executeSelectMany();

            const rows: {
                id: number;
                name: string;
                channel: 'email' | 'sms';
                destination: string;
                sentCount: number;
            }[] = [];

            for (const row of rawRows) {
                let parsed: unknown;
                try {
                    parsed = row.rawChannel ? JSON.parse(row.rawChannel) : undefined;
                } catch {
                    continue;
                }

                if (parsed !== 'email' && parsed !== 'sms')
                    continue;

                const destination = parsed === 'sms'
                    ? (row.phoneNumber?.trim() || 'Missing phone number')
                    : (row.emailAddress?.trim() || 'Missing e-mail address');

                rows.push({
                    id: row.id,
                    name: row.name,
                    channel: parsed,
                    destination,
                    sentCount: row.sentCount,
                });
            }

            const search = params.search?.trim().toLowerCase();
            const filtered = search
                ? rows.filter(row =>
                    row.name.toLowerCase().includes(search) ||
                    row.destination.toLowerCase().includes(search))
                : rows;

            const { field, direction } = params.sort;
            filtered.sort((a, b) => {
                let comparison = 0;
                if (field === 'name')
                    comparison = a.name.localeCompare(b.name);
                else if (field === 'channel')
                    comparison = a.channel.localeCompare(b.channel);
                else if (field === 'destination')
                    comparison = a.destination.localeCompare(b.destination);
                else if (field === 'sentCount')
                    comparison = a.sentCount - b.sentCount;
                else if (field === 'id')
                    comparison = a.id - b.id;

                return direction === 'asc' ? comparison : -comparison;
            });

            return {
                rowCount: filtered.length,
                rows: filtered,
            };
        },

        async update(row, previousRow, props) {
            if (row.channel === previousRow.channel)
                return row;

            const contact = await db.selectFrom(tUsers)
                .where(tUsers.userId.equals(row.id))
                    .and(tUsers.anonymized.isNull())
                .select({
                    emailAddress: tUsers.username,
                    phoneNumber: tUsers.phoneNumber,
                })
                .executeSelectNoneOrOne();

            if (!contact)
                return false;

            const destination = row.channel === 'sms'
                ? contact.phoneNumber?.trim()
                : contact.emailAddress?.trim();

            if (!destination)
                return false;

            await writeUserSetting(row.id, 'user-schedule-reminder-channel', row.channel);

            LogBuilder.for('UpdateAccountSubscriptions')
                .withInitiatorUser(props.user)
                .withAffectedUser(row.id)
                .withSeverity('Warning')
                .record({
                    added: [],
                    updated: [ `Schedule reminders (${row.channel})` ],
                    removed: [],
                });

            return {
                ...row,
                destination,
            };
        },

        async delete(row, props) {
            await writeUserSetting(row.id, 'user-schedule-reminder-channel', undefined);

            LogBuilder.for('UpdateAccountSubscriptions')
                .withInitiatorUser(props.user)
                .withAffectedUser(row.id)
                .withSeverity('Warning')
                .record({
                    added: [],
                    updated: [],
                    removed: [ `Schedule reminders (${row.channel})` ],
                });

            return true;
        },
    });
