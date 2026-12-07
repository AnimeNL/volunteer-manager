// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import StreamIcon from '@mui/icons-material/Stream';

import type { ReminderDeliveryChannel } from '@lib/reminders/ReminderChannels';
import { DataTable, createDataSource, withRowModel, type Column, type ExtractRowModel }
    from '@app/admin/components/DataTable';
import { EligibilityCell, EligibilityHeader } from './SubscriptionCells';
import { LogBuilder } from '@lib/log';
import { ReminderSignUpAction } from './ReminderSignUpAction';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SubscriptionTestAction } from './SubscriptionTestAction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import {
    getReminderChannelLabel, isPhoneReminderChannel, parseReminderChannel,
} from '@lib/reminders/ReminderChannels';
import { publishSubscriptionTest } from './SubscriptionActions';
import { queryUsersWithPermission } from '@app/admin/lib/queryUsersWithPermission';
import { requireAuthentication } from '@lib/auth';
import { writeUserSetting } from '@lib/UserSettings';
import db, { tScheduleReminders, tSubscriptions, tUsers, tUsersSettings } from '@lib/database';

import { kReminderDeliveryChannels } from '@lib/reminders/ReminderChannels';

/**
 * Data source through which subscriptions can be retrieved.
 */
const subscriptionsDataSource = createDataSource('admin/system/subscriptions', withRowModel({
    /**
     * Unique ID of the volunteer.
     */
    id: z.number(),

    /**
     * Whether the use is eligible to be subscribed to publications.
     */
    eligible: z.boolean(),

    /**
     * Name of the volunteer.
     */
    name: z.string(),

    /**
     * Number of subscriptions this volunteer has.
     */
    subscriptionCount: z.number(),

    /**
     * Label to display indicating how many active subscriptions there are.
     */
    subscriptionLabel: z.string().nullable(),

}), {
    async authorize(operation, props) {
        await requireAuthentication(props.authenticationContext, 'system.subscriptions.management');
    },

    async list(params) {
        const eligibleUsers = await queryUsersWithPermission('system.subscriptions.eligible');
        const eligibleUserIds = new Set(eligibleUsers.map(user => user.id));

        const subscriptionsJoin = tSubscriptions.forUseInLeftJoin();

        const allUsers = await db.selectFrom(tUsers)
            .leftJoin(subscriptionsJoin)
                .on(subscriptionsJoin.subscriptionUserId.equals(tUsers.userId))
            .select({
                id: tUsers.userId,
                name: tUsers.name,
                subscriptionCount: db.count(subscriptionsJoin.subscriptionId),
            })
            .groupBy(tUsers.userId)
            .executeSelectMany();

        const rows = allUsers
            .map(user => ({
                ...user,
                eligible: eligibleUserIds.has(user.id),
                subscriptionLabel:
                    user.subscriptionCount === 0
                        ? null
                        : user.subscriptionCount > 1
                            ? `${user.subscriptionCount} active subscriptions`
                            : `${user.subscriptionCount} active subscription`,
            }))
            .filter(row => row.subscriptionCount || row.eligible)
            .filter(row => {
                if (!params.search)
                    return true;

                return row.name.toLowerCase().includes(params.search.toLowerCase());
            });

        const sortField = params.sort.field;
        const sortDirection = params.sort.direction;

        rows.sort((a, b) => {
            let comparison = 0;
            if (sortField === 'name') {
                comparison = a.name.localeCompare(b.name);
            } else if (sortField === 'subscriptionCount') {
                comparison = a.subscriptionCount - b.subscriptionCount;
            } else if (sortField === 'id') {
                comparison = a.id - b.id;
            }
            return sortDirection === 'asc' ? comparison : -comparison;
        });

        return {
            rowCount: rows.length,
            rows,
        };
    },
});

/**
 * Data source backing the volunteer schedule reminders `<DataTable>` on the Subscriptions page.
 * Lists opted-in volunteers, supports inline channel updates (`email` / `sms` / `whatsapp`), and
 * allows admins to opt volunteers out.
 */
const remindersDataSource = createDataSource('admin/system/subscriptions/reminders', withRowModel({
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
    channel: z.enum(kReminderDeliveryChannels),

    /**
     * Contact address used for the selected channel (e-mail address or phone number).
     */
    destination: z.string(),

    /**
     * Total number of schedule reminders dispatched to this volunteer.
     */
    sentCount: z.number(),

}), {
    async authorize(_operation, props) {
        await requireAuthentication(props.authenticationContext, 'system.subscriptions.management');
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
            channel: ReminderDeliveryChannel;
            destination: string;
            sentCount: number;
        }[] = [];

        for (const row of rawRows) {
            const channel = parseReminderChannel(row.rawChannel);
            if (!channel)
                continue;

            const destination = isPhoneReminderChannel(channel)
                ? (row.phoneNumber?.trim() || 'Missing phone number')
                : (row.emailAddress?.trim() || 'Missing e-mail address');

            rows.push({
                id: row.id,
                name: row.name,
                channel,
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

        const destination = isPhoneReminderChannel(row.channel)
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

/**
 * The <SubscriptionPage> is the main page of the subscription functionality, which allows us to
 * selectively sign up certain people to automated and/or privileged messaging.
 */
export default async function SubscriptionPage() {
    const { access } = await requireAuthentication('system.subscriptions.management');

    let action: React.ReactNode;
    if (access.can('system.integrations'))
        action = <SubscriptionTestAction testFn={publishSubscriptionTest} />;

    const columns: Column<ExtractRowModel<typeof subscriptionsDataSource>>[] = [
        {
            display: 'flex',
            field: 'id',
            headerAlign: 'center',
            headerName: '',
            align: 'center',
            width: 50,
            sortable: false,

            template: 'component',
            templateProps: {
                headerComponent: EligibilityHeader,
                component: EligibilityCell,
            },
        },
        {
            field: 'name',
            headerName: 'Volunteer',
            flex: 1.5,
            sortable: true,

            template: 'text',
            templateProps: {
                href: '/admin/system/subscriptions/{id}',
            },
        },
        {
            field: 'subscriptionCount',
            headerName: 'Active subscriptions',
            flex: 1,
            sortable: true,

            template: 'text',
            templateProps: {
                field: 'subscriptionLabel',
            },
        },
    ];

    const reminderOptInCount = await db.selectFrom(tUsersSettings)
        .where(tUsersSettings.settingName.equals('user-schedule-reminder-channel'))
            .and(tUsersSettings.settingValue.isNotNull())
        .selectCountAll()
        .executeSelectOne();

    const reminderColumns: Column<ExtractRowModel<typeof remindersDataSource>>[] = [
        {
            field: 'name',
            headerName: 'Volunteer',
            flex: 1.5,
            sortable: true,

            template: 'text',
            templateProps: {
                href: '/admin/organisation/accounts/{id}',
            },
        },
        {
            field: 'channel',
            headerName: 'Channel',
            flex: 0.75,
            sortable: true,
            editable: true,

            type: 'singleSelect',
            valueOptions: kReminderDeliveryChannels.map(value => ({
                value,
                label: getReminderChannelLabel(value),
            })),

            editorProps: {
                required: true,
            },
        },
        {
            field: 'destination',
            headerName: 'Destination',
            flex: 1.5,
            sortable: true,

            template: 'text',
        },
        {
            field: 'sentCount',
            headerName: 'Sent',
            flex: 0.6,
            sortable: true,

            template: 'number',
            templateProps: {},
        },
    ];

    return (
        <>
            <Section icon={ <StreamIcon color="primary" /> } headerAction={action}
                     title="Subscriptions" breadcrumbs={[
                         { label: 'Communication', href: '/admin/system/communication' },
                         { label: 'Subscriptions' },
                     ]}>
                <SectionIntroduction>
                    Any person granted the <strong>subscription eligibility permission</strong> can
                    be subscribed to a variety of notifications.
                </SectionIntroduction>
            </Section>
            <Section noHeader>
                <DataTable
                    columns={columns}
                    source={subscriptionsDataSource}
                    defaultSort={{ field: 'name', sort: 'asc' }}
                    pageSize={100}
                    listViewProps={{
                        primaryField: 'name',
                        secondaryField: 'subscriptionLabel',
                        linkTemplate: './subscriptions/{id}',
                        startComponent: EligibilityCell,
                    }}
                />
            </Section>
            <Section icon={ <NotificationsActiveOutlinedIcon color="primary" /> }
                     headerAction={ <ReminderSignUpAction /> }
                     title="Schedule reminders">
                <SectionIntroduction>
                    Volunteers who have opted in to upcoming shift and favourited-event reminders.
                    Edit a row to switch channels, or remove a row to opt them out.
                </SectionIntroduction>
                <DataTable
                    key={reminderOptInCount}
                    columns={reminderColumns}
                    source={remindersDataSource}
                    defaultSort={{ field: 'name', sort: 'asc' }}
                    disableQueryParams
                    pageSize={100}
                    subject="reminder opt-in"
                    listViewProps={{
                        primaryField: 'name',
                        secondaryField: 'destination',
                        linkTemplate: '/admin/organisation/accounts/{id}',
                    }}
                />
            </Section>
        </>
    );
}

export const generateMetadata = createGenerateMetadataFn('Subscriptions', 'Communication');
