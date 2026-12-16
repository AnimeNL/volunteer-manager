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
import { TemporalTypeAdapter } from '../TemporalTypeAdapter';

export class YourTicketProviderPurchasesTable extends Table<DBConnection, 'YourTicketProviderPurchasesTable'> {
    ytpPurchaseId = this.column('ytp_purchase_id', 'int');
    ytpPurchaseEventId = this.column('ytp_purchase_event_id', 'int');
    ytpPurchaseComplimentary = this.column('ytp_purchase_complimentary', 'boolean');
    ytpPurchaseDateCancelled = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('ytp_purchase_date_cancelled', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    ytpPurchaseDatePaid = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('ytp_purchase_date_paid', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    ytpPurchaseItemId = this.column('ytp_purchase_item_id', 'int');
    ytpPurchaseItemTicketId = this.column('ytp_purchase_item_ticket_id', 'int');
    ytpPurchaseItemBarcode = this.column('ytp_purchase_item_barcode', 'string');
    ytpPurchaseItemHolder = this.optionalColumnWithDefaultValue('ytp_purchase_item_holder', 'string');
    ytpPurchaseItemUpdated = this.column<Temporal.ZonedDateTime>('ytp_purchase_item_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('your_ticket_provider_purchases');
    }
}

export const tYourTicketProviderPurchases = new YourTicketProviderPurchasesTable();
