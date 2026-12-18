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

export const kSaleCategory = {
    Event: 'Event',
    Hidden: 'Hidden',
    Locker: 'Locker',
    LockerFriday: 'LockerFriday',
    LockerSaturday: 'LockerSaturday',
    LockerSunday: 'LockerSunday',
    LockerWeekend: 'LockerWeekend',
    TicketFriday: 'TicketFriday',
    TicketSaturday: 'TicketSaturday',
    TicketSunday: 'TicketSunday',
    TicketWeekend: 'TicketWeekend',
} as const;

const kSaleCategoryType = EnumType.of('SaleCategory', Object.values(kSaleCategory));

export type SaleCategory = keyof typeof kSaleCategory;

export class EventsSalesConfigurationTable extends Table<DBConnection, 'EventsSalesConfigurationTable'> {
    eventId = this.column('event_id', 'int');
    saleId = this.column('sale_id', 'int');
    saleCategory = this.optionalColumnWithDefaultValue('sale_category', kSaleCategoryType);
    saleCategoryLimit = this.optionalColumnWithDefaultValue('sale_category_limit', 'int');
    saleDescription = this.optionalColumnWithDefaultValue('sale_description', 'string');
    salePrice = this.optionalColumnWithDefaultValue('sale_price', 'double');
    saleProduct = this.column('sale_product', 'string');
    saleEventId = this.optionalColumnWithDefaultValue('sale_event_id', 'int');

    constructor() {
        super('events_sales_configuration');
    }
}

export const tEventsSalesConfiguration = new EventsSalesConfigurationTable();
