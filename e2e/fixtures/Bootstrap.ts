// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { InsertableRow } from 'ts-sql-query/extras/types';
import type { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '@lib/database/Connection';
import type { E2eDatabase } from './Database';
import {
    tContent, tEnvironments, tEnvironmentsEvents, tEvents, tEventsTeams, tLogs, tRoles, tTasks,
    tTeams, tTeamsRoles, tUsers, tUsersAuth, tUsersEvents, tUsersPasskeys, tUsersSessions,
} from '@lib/database';

import { kContentType, kEnvironmentPurpose, kEventAvailabilityStatus } from '@lib/database/Types';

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
        teamFlagEnableScheduling: 1,
        teamFlagManagesContent: 1,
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
        roleHotelEligible: 1,
        roleTrainingEligible: 1,
    },
];

const teamsRoles: InsertableRow<typeof tTeamsRoles>[] = [
    {
        teamId: 1,
        roleId: 1,
        roleDefault: 1,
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
        eventTimingPublished: 1,
        eventAvailabilityStatus: kEventAvailabilityStatus.Available,
        eventLocation: 'Broodfabriek, Rijswijk',
        eventTimezone: 'Europe/Amsterdam',
        hotelEnabled: 1,
        trainingEnabled: 1,
    },
];

const eventsTeams: InsertableRow<typeof tEventsTeams>[] = [
    {
        eventId: 1,
        teamId: 1,
        teamTargetSize: 20,
        enableTeam: 1,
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
        revisionVisible: 1,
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

    // Runtime tables cleared on each bootstrap so tests start with a clean slate:
    defineBootstrapTable(tUsers, []),
    defineBootstrapTable(tUsersAuth, []),
    defineBootstrapTable(tUsersSessions, []),
    defineBootstrapTable(tUsersPasskeys, []),
    defineBootstrapTable(tUsersEvents, []),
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
