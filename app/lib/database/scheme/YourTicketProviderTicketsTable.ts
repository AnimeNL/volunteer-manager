// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '../Connection';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export class YourTicketProviderTicketsTable extends Table<DBConnection, 'YourTicketProviderTicketsTable'> {
    ytpTicketId = this.column('ytp_ticket_id', 'int');
    ytpTicketEventId = this.column('ytp_ticket_event_id', 'int');
    ytpTicketName = this.column('ytp_ticket_name', 'string');
    ytpTicketPrice = this.column('ytp_ticket_price', 'int');
    ytpTicketAmount = this.column('ytp_ticket_amount', 'int');
    ytpTicketSoldOut = this.column('ytp_ticket_sold_out', 'boolean');
    ytpTicketLive = this.column('ytp_ticket_live', 'boolean');
    ytpTicketIsSubproduct = this.column('ytp_ticket_is_subproduct', 'boolean');
    ytpTicketSalesStart = this.optionalColumnWithDefaultValue('ytp_ticket_sales_start', UtcZonedDateTimeType);
    ytpTicketSalesEnd = this.optionalColumnWithDefaultValue('ytp_ticket_sales_end', UtcZonedDateTimeType);
    ytpTicketCreated = this.column('ytp_ticket_created', UtcZonedDateTimeType);
    ytpTicketUpdated = this.column('ytp_ticket_updated', UtcZonedDateTimeType);
    ytpTicketDeleted = this.optionalColumnWithDefaultValue('ytp_ticket_deleted', UtcZonedDateTimeType);

    constructor() {
        super('your_ticket_provider_tickets');
    }
}

export const tYourTicketProviderTickets = new YourTicketProviderTicketsTable();
