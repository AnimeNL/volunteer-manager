// @ts-nocheck
// biome-ignore-all lint/style/useImportType: not feasible
/**
 * DO NOT EDIT:
 *
 * This file has been auto-generated from database schema using ts-sql-codegen.
 * Any changes will be overwritten.
 */
import { Table } from "ts-sql-query/Table";
import type { DBConnection } from "../Connection";

export const kTicketProvider = {
    Weeztix: "Weeztix",
    YourTicketProvider: "YourTicketProvider",
} as const;

export type TicketProvider = keyof typeof kTicketProvider;

export class UsersEventsTicketsTable extends Table<DBConnection, 'UsersEventsTicketsTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    teamIdPrimary = this.optionalColumnWithDefaultValue('team_id_primary', 'int');
    ticketFunctionOverride = this.optionalColumnWithDefaultValue('ticket_function_override', 'string');
    ticketOrganisationOverride = this.optionalColumnWithDefaultValue('ticket_organisation_override', 'string');
    ticketProvider = this.column<TicketProvider>('ticket_provider', 'enum', 'TicketProvider');
    ticketProviderPurchaseId = this.column('ticket_provider_purchase_id', 'string');

    constructor() {
        super('users_events_tickets');
    }
}

export const tUsersEventsTickets = new UsersEventsTicketsTable();

