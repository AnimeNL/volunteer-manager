// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { InsertableRow, Table } from 'ts-sql-query';
import crypto from 'node:crypto';

import type { DBConnection } from '@lib/database';
import type { E2eDatabase } from './Database';
import {
    tActivities, tActivitiesAreas, tActivitiesLocations, tActivitiesTimeslots, tContent,
    tDisplays, tDisplaysRequests, tEnvironments, tEnvironmentsEvents, tEvents, tEventsTeams,
    tLogs, tPermissions, tRoles, tSchedule, tScheduleLogs, tScheduleReminders, tScheduleSwaps,
    tSettings, tShifts, tShiftsCategories, tSubscriptions, tSubscriptionsPublications, tTasks,
    tTeams, tTeamsRoles, tUsers, tUsersAuth, tUsersEvents, tUsersEventsFavourites,
    tUsersEventsPreferencesAvailability, tUsersEventsPreferencesHotel,
    tUsersEventsPreferencesParticipation, tUsersEventsPreferencesRefunds,
    tUsersEventsPreferencesTraining, tUsersPasskeys, tUsersSessions, tUsersSettings,
} from '@lib/database';

import {
    kAuthType, kContentType, kEnvironmentPurpose, kEventAvailabilityStatus,
} from '@lib/database';

/**
 * Generates an OWASP Argon2id PHC string compatible with `app/lib/auth/Password.ts` using a
 * deterministic salt so seeded credentials verify through the real authentication path.
 */
function hashBootstrapPassword(password: string): string {
    const salt = Buffer.from('e2e-argon2-salt!', 'utf8');
    const derived = crypto.argon2Sync('argon2id', {
        message: Buffer.from(password, 'utf8'),
        nonce: salt,
        memory: 19_456,
        passes: 2,
        parallelism: 1,
        tagLength: 32,
    });

    const saltB64 = salt.toString('base64').replace(/=+$/, '');
    const tagB64 = derived.toString('base64').replace(/=+$/, '');

    return `$argon2id$v=19$m=19456,t=2,p=1$${saltB64}$${tagB64}`;
}

/**
 * Credentials and identity for the pre-activated volunteer account seeded by `bootstrapDatabase()`.
 */
export const kBootstrapVolunteer = {
    userId: 1,
    email: 'steward@animecon.nl',
    firstName: 'Bob',
    lastName: 'Steward',
    password: 'Correct-Horse-Battery-99!',
} as const;

export const kBootstrapAdmin = {
    userId: 2,
    email: 'admin@animecon.nl',
    firstName: 'Carol',
    lastName: 'Admin',
    password: 'Correct-Horse-Battery-99!',
} as const;

export const kBootstrapSecondVolunteer = {
    userId: 3,
    email: 'colleague@animecon.nl',
    firstName: 'Alice',
    lastName: 'Steward',
    password: 'Correct-Horse-Battery-99!',
} as const;

// =================================================================================================
// Editable bootstrap data
// =================================================================================================

const kNow = Temporal.Now.zonedDateTimeISO('UTC');

const environments: InsertableRow<typeof tEnvironments>[] = [
    {
        environmentId: 1,
        environmentDomain: 'stewards.team',
        environmentTitle: 'AnimeCon Stewards',
        environmentDescription: 'End-to-end testing environment for the Volunteer Manager.',
        environmentColourLightMode: '#1b5e20',
        environmentColourDarkMode: '#4caf50',
        environmentPurpose: kEnvironmentPurpose.LandingPage,
    },
];

const teams: InsertableRow<typeof tTeams>[] = [
    {
        teamId: 1,
        teamSlug: 'stewards',
        teamName: 'Steward',
        teamPlural: 'Stewards',
        teamTitle: 'Stewards',
        teamDescription: 'Stewards team for end-to-end tests.',
        teamEnvironment: 'stewards.team',
        teamEnvironmentId: 1,
        teamInviteKey: 'e2e-stewards-invite',
        teamEmailAccountId: 0,
        teamFlagEnableScheduling: true,
        teamFlagEnableShiftSwaps: true,
        teamFlagManagesContent: true,
        teamColourLightTheme: '#1b5e20',
        teamColourDarkTheme: '#4caf50',
    },
];

const roles: InsertableRow<typeof tRoles>[] = [
    {
        roleId: 1,
        roleName: 'Steward',
        roleOrder: 1,
        roleAvailabilityEventLimit: 4,
        roleHotelEligible: true,
        roleTrainingEligible: true,
    },
];

const teamsRoles: InsertableRow<typeof tTeamsRoles>[] = [
    {
        teamId: 1,
        roleId: 1,
        roleDefault: true,
    },
];

const events: InsertableRow<typeof tEvents>[] = [
    {
        eventId: 1,
        eventName: 'AnimeCon 2026: E2E',
        eventShortName: 'AnimeCon 2026',
        eventSlug: '2026',
        eventStartTime: kNow.add({ days: 30 }),
        eventEndTime: kNow.add({ days: 32 }),
        eventTimingPublished: true,
        eventAvailabilityStatus: kEventAvailabilityStatus.Available,
        eventLocation: 'Broodfabriek, Rijswijk',
        eventTimezone: 'Europe/Amsterdam',
        hotelEnabled: true,
        hotelInformationPublished: true,
        hotelPreferencesStart: kNow.subtract({ days: 1 }),
        hotelPreferencesEnd: kNow.add({ days: 14 }),
        knowledgeEnabled: true,
        trainingEnabled: true,
        trainingInformationPublished: true,
        trainingPreferencesStart: kNow.subtract({ days: 1 }),
        trainingPreferencesEnd: kNow.add({ days: 14 }),
    },
];

const eventsTeams: InsertableRow<typeof tEventsTeams>[] = [
    {
        eventId: 1,
        teamId: 1,
        teamTargetSize: 20,
        enableTeam: true,
    },
];

const environmentsEvents: InsertableRow<typeof tEnvironmentsEvents>[] = [
    {
        environmentId: 1,
        eventId: 1,
        environmentAcceptApplicationsStart: kNow.subtract({ days: 7 }),
        environmentAcceptApplicationsEnd: kNow.add({ days: 21 }),
        environmentPublishContentStart: kNow.subtract({ days: 7 }),
        environmentPublishContentEnd: kNow.add({ days: 60 }),
        environmentPublishPortalStart: kNow.subtract({ days: 1 }),
        environmentPublishPortalEnd: kNow.add({ days: 35 }),
    },
];

const content: InsertableRow<typeof tContent>[] = [
    {
        contentId: 1,
        eventId: 0,
        teamId: 1,
        contentPath: 'message/registration',
        contentTitle: 'Activate your AnimeCon Volunteer Manager account',
        contentType: kContentType.Page,
        content: 'Hi {name}, activate your account here: {link}',
        revisionAuthorId: 0,
        revisionVisible: true,
    },
];

const permissions: InsertableRow<typeof tPermissions>[] = [
    {
        permissionId: 'event.visible',
        permissionName: 'Event visibility',
        permissionDescription: 'Whether hidden events are visible to the user.',
        permissionWarning: false,
    },
];

const settings: InsertableRow<typeof tSettings>[] = [
    {
        settingName: 'schedule-backup-offers-daily-limit',
        settingValue: '2',
    },
    {
        settingName: 'schedule-emergency-phone-number',
        settingValue: '"tel:+31600000000"',
    },
    {
        settingName: 'schedule-enable-backup-offers',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-enable-calendar-subscription',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-enable-open-shifts',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-enable-shift-offers',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-enable-shift-swaps',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-reminders-channel-email',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-reminders-include-favourites',
        settingValue: 'true',
    },
    {
        settingName: 'schedule-reminders-lead-minutes',
        settingValue: '15',
    },
];

const users: InsertableRow<typeof tUsers>[] = [
    {
        userId: kBootstrapVolunteer.userId,
        username: kBootstrapVolunteer.email,
        firstName: kBootstrapVolunteer.firstName,
        lastName: kBootstrapVolunteer.lastName,
        gender: 'Other',
        birthdate: Temporal.PlainDate.from('1995-06-15'),
        phoneNumber: '+31612345678',
        activated: true,
        sessionToken: 1,
    },
    {
        userId: kBootstrapAdmin.userId,
        username: kBootstrapAdmin.email,
        firstName: kBootstrapAdmin.firstName,
        lastName: kBootstrapAdmin.lastName,
        gender: 'Other',
        birthdate: Temporal.PlainDate.from('1990-01-01'),
        phoneNumber: '+31612345679',
        activated: true,
        sessionToken: 1,
        permissionsGrants: 'root',
    },
    {
        userId: kBootstrapSecondVolunteer.userId,
        username: kBootstrapSecondVolunteer.email,
        firstName: kBootstrapSecondVolunteer.firstName,
        lastName: kBootstrapSecondVolunteer.lastName,
        gender: 'Other',
        birthdate: Temporal.PlainDate.from('1996-03-20'),
        phoneNumber: '+31612345680',
        activated: true,
        sessionToken: 1,
    },
];

const usersAuth: InsertableRow<typeof tUsersAuth>[] = [
    {
        userId: kBootstrapVolunteer.userId,
        authType: kAuthType.password,
        authValue: hashBootstrapPassword(kBootstrapVolunteer.password),
    },
    {
        userId: kBootstrapAdmin.userId,
        authType: kAuthType.password,
        authValue: hashBootstrapPassword(kBootstrapAdmin.password),
    },
    {
        userId: kBootstrapSecondVolunteer.userId,
        authType: kAuthType.password,
        authValue: hashBootstrapPassword(kBootstrapSecondVolunteer.password),
    },
];

// =================================================================================================
// Bootstrap execution
// =================================================================================================

interface BootstrapTableEntry {
    clear: (connection: DBConnection) => Promise<void>;
    insert: (connection: DBConnection) => Promise<void>;
}

/**
 * Pairs a `ts-sql-query` table with its typed bootstrap rows, preserving compile-time row
 * validation while allowing heterogeneous tables to be iterated in dependency order.
 */
function defineBootstrapTable<T extends Table<DBConnection, any>>(
    table: T, rows: readonly InsertableRow<T>[]): BootstrapTableEntry
{
    return {
        clear: async (connection: DBConnection) => {
            await connection.deleteAllowingNoWhereFrom(table as any).executeDelete();
        },
        insert: async (connection: DBConnection) => {
            if (rows.length === 0)
                return;

            await connection.insertInto(table as any).values(rows as any).executeInsert();
        },
    };
}

/**
 * Tables populated during E2E bootstrap in parent-to-child dependency order. Deletion runs in
 * reverse order so foreign key constraints are respected inside the transaction.
 */
const kBootstrapTables: readonly BootstrapTableEntry[] = [
    defineBootstrapTable(tEnvironments, environments),
    defineBootstrapTable(tTeams, teams),
    defineBootstrapTable(tRoles, roles),
    defineBootstrapTable(tTeamsRoles, teamsRoles),
    defineBootstrapTable(tEvents, events),
    defineBootstrapTable(tEventsTeams, eventsTeams),
    defineBootstrapTable(tEnvironmentsEvents, environmentsEvents),
    defineBootstrapTable(tContent, content),
    defineBootstrapTable(tPermissions, permissions),
    defineBootstrapTable(tSettings, settings),
    defineBootstrapTable(tShiftsCategories, []),
    defineBootstrapTable(tUsers, users),
    defineBootstrapTable(tUsersAuth, usersAuth),

    // Runtime tables cleared on each bootstrap so tests start with a clean slate:
    defineBootstrapTable(tUsersSessions, []),
    defineBootstrapTable(tUsersSettings, []),
    defineBootstrapTable(tUsersPasskeys, []),
    defineBootstrapTable(tUsersEvents, []),
    defineBootstrapTable(tUsersEventsPreferencesAvailability, []),
    defineBootstrapTable(tUsersEventsPreferencesHotel, []),
    defineBootstrapTable(tUsersEventsPreferencesParticipation, []),
    defineBootstrapTable(tUsersEventsPreferencesRefunds, []),
    defineBootstrapTable(tUsersEventsPreferencesTraining, []),
    defineBootstrapTable(tShifts, []),
    defineBootstrapTable(tActivitiesAreas, []),
    defineBootstrapTable(tActivitiesLocations, []),
    defineBootstrapTable(tActivities, []),
    defineBootstrapTable(tActivitiesTimeslots, []),
    defineBootstrapTable(tUsersEventsFavourites, []),
    defineBootstrapTable(tDisplays, []),
    defineBootstrapTable(tDisplaysRequests, []),
    defineBootstrapTable(tSubscriptions, []),
    defineBootstrapTable(tSubscriptionsPublications, []),
    defineBootstrapTable(tScheduleReminders, []),
    defineBootstrapTable(tSchedule, []),
    defineBootstrapTable(tScheduleLogs, []),
    defineBootstrapTable(tScheduleSwaps, []),
    defineBootstrapTable(tTasks, []),
    defineBootstrapTable(tLogs, []),
];

/**
 * Resets and populates the E2E database with the baseline fixtures defined above in a single
 * transaction. Throws if the transaction fails.
 */
export async function bootstrapDatabase(db: E2eDatabase): Promise<void> {
    const connection = db.connection;

    await connection.transaction(async () => {
        for (let index = kBootstrapTables.length - 1; index >= 0; index--)
            await kBootstrapTables[index].clear(connection);

        for (const entry of kBootstrapTables)
            await entry.insert(connection);
    });
}
