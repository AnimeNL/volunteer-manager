// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import StreamIcon from '@mui/icons-material/Stream';

import { DataTable, createDataSource, withRowModel, type Column, type ExtractRowModel }
    from '@app/admin/components/DataTable';
import { EligibilityCell, EligibilityHeader } from './SubscriptionCells';
import { ReminderSignUpAction } from './ReminderSignUpAction';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { SubscriptionTestAction } from './SubscriptionTestAction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { publishSubscriptionTest } from './SubscriptionActions';
import { queryUsersWithPermission } from '@app/admin/lib/queryUsersWithPermission';
import { requireAuthentication } from '@lib/auth';
import { scheduleRemindersDataSource } from './ScheduleRemindersDataSource';
import db, { tSubscriptions, tUsers, tUsersSettings } from '@lib/database';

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

    const reminderColumns: Column<ExtractRowModel<typeof scheduleRemindersDataSource>>[] = [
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
            valueOptions: [
                { value: 'email', label: 'Email' },
                { value: 'sms', label: 'SMS' },
            ],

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
                    Edit a row to switch between Email and SMS, or remove a row to opt them out.
                </SectionIntroduction>
                <DataTable
                    key={reminderOptInCount}
                    columns={reminderColumns}
                    source={scheduleRemindersDataSource}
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
