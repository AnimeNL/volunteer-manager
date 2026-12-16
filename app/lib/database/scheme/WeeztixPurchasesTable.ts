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
import { BlobTypeAdapter } from '../BlobTypeAdapter';
import { TemporalTypeAdapter } from '../TemporalTypeAdapter';

export class WeeztixPurchasesTable extends Table<DBConnection, 'WeeztixPurchasesTable'> {
    weeztixGuid = this.column('weeztix_guid', 'string');
    weeztixTicketGuid = this.optionalColumnWithDefaultValue('weeztix_ticket_guid', 'string');
    weeztixOrderGuid = this.column('weeztix_order_guid', 'string');
    weeztixEventGuid = this.column('weeztix_event_guid', 'string');
    weeztixPurchaseTypeGuid = this.column('weeztix_purchase_type_guid', 'string');
    weeztixPurchaseName = this.optionalColumnWithDefaultValue<Uint8Array<ArrayBuffer>>('weeztix_purchase_name', 'custom', 'Blob', BlobTypeAdapter);
    weeztixPurchasePrice = this.column('weeztix_purchase_price', 'int');
    weeztixPurchaseCreated = this.column<Temporal.ZonedDateTime>('weeztix_purchase_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixPurchaseUpdated = this.column<Temporal.ZonedDateTime>('weeztix_purchase_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixPurchaseDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('weeztix_purchase_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('weeztix_purchases');
    }
}

export const tWeeztixPurchases = new WeeztixPurchasesTable();
