// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { EnumType } from 'ts-sql-query';
import { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '../Connection';

export const kTicketProvider = {
    Weeztix: 'Weeztix',
    YourTicketProvider: 'YourTicketProvider',
} as const;

const kTicketProviderType = EnumType.of('TicketProvider', Object.values(kTicketProvider));

export type TicketProvider = keyof typeof kTicketProvider;

export class UsersEventsTicketsTable extends Table<DBConnection, 'UsersEventsTicketsTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    teamIdPrimary = this.optionalColumnWithDefaultValue('team_id_primary', 'int');
    ticketFunctionOverride = this.optionalColumnWithDefaultValue('ticket_function_override', 'string');
    ticketOrganisationOverride = this.optionalColumnWithDefaultValue('ticket_organisation_override', 'string');
    ticketProvider = this.column('ticket_provider', kTicketProviderType);
    ticketProviderPurchaseId = this.column('ticket_provider_purchase_id', 'string');

    constructor() {
        super('users_events_tickets');
    }
}

export const tUsersEventsTickets = new UsersEventsTicketsTable();
