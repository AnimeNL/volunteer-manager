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

export class EventsSalesTable extends Table<DBConnection, 'EventsSalesTable'> {
    eventId = this.column('event_id', 'int');
    eventSaleId = this.column('event_sale_id', 'int');
    eventSaleDate = this.column('event_sale_date', 'plainDate');
    eventSaleCount = this.column('event_sale_count', 'int');
    eventSaleUpdated = this.column('event_sale_updated', UtcZonedDateTimeType);

    constructor() {
        super('events_sales');
    }
}

export const tEventsSales = new EventsSalesTable();
