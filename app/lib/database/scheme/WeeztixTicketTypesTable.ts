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
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export const kWeeztixTicketType = {
    Product: 'Product',
    Ticket: 'Ticket',
} as const;

const kWeeztixTicketTypeType = EnumType.of('WeeztixTicketType', Object.values(kWeeztixTicketType));

export type WeeztixTicketType = keyof typeof kWeeztixTicketType;

export class WeeztixTicketTypesTable extends Table<DBConnection, 'WeeztixTicketTypesTable'> {
    weeztixGuid = this.column('weeztix_guid', 'string');
    weeztixEventGuid = this.column('weeztix_event_guid', 'string');
    weeztixTicketType = this.column('weeztix_ticket_type', kWeeztixTicketTypeType);
    weeztixTicketName = this.column('weeztix_ticket_name', 'string');
    weeztixTicketDescription = this.optionalColumnWithDefaultValue('weeztix_ticket_description', 'string');
    weeztixTicketPrice = this.column('weeztix_ticket_price', 'int');
    weeztixTicketAvailable = this.column('weeztix_ticket_available', 'int');
    weeztixTicketSold = this.column('weeztix_ticket_sold', 'int');
    weeztixTicketScanned = this.column('weeztix_ticket_scanned', 'int');
    weeztixTicketStatus = this.column('weeztix_ticket_status', 'string');
    weeztixTicketCreated = this.column('weeztix_ticket_created', UtcZonedDateTimeType);
    weeztixTicketUpdated = this.column('weeztix_ticket_updated', UtcZonedDateTimeType);
    weeztixTicketDeleted = this.optionalColumnWithDefaultValue('weeztix_ticket_deleted', UtcZonedDateTimeType);

    constructor() {
        super('weeztix_ticket_types');
    }
}

export const tWeeztixTicketTypes = new WeeztixTicketTypesTable();
