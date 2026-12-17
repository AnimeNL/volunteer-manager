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
import { createEncryptedColumnAdapter } from '../ColumnCrypto';
import { TemporalTypeAdapter } from '../TemporalTypeAdapter';

const kWeeztixOrderNameAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_orders',
    column: 'weeztix_order_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixOrdersWeeztixOrderName',
    anonymizedLabel: '(anonymized)',
});

export class WeeztixOrdersTable extends Table<DBConnection, 'WeeztixOrdersTable'> {
    weeztixGuid = this.column('weeztix_guid', 'string');
    weeztixEventGuid = this.column('weeztix_event_guid', 'string');
    weeztixOrderName = this.optionalColumnWithDefaultValue<string>('weeztix_order_name', 'custom', 'EncryptedWeeztixOrdersWeeztixOrderName', kWeeztixOrderNameAdapter);
    weeztixOrderStatus = this.column('weeztix_order_status', 'string');
    weeztixOrderUtmSource = this.optionalColumnWithDefaultValue('weeztix_order_utm_source', 'string');
    weeztixOrderUtmMedium = this.optionalColumnWithDefaultValue('weeztix_order_utm_medium', 'string');
    weeztixOrderUtmCampaign = this.optionalColumnWithDefaultValue('weeztix_order_utm_campaign', 'string');
    weeztixOrderUtmTerm = this.optionalColumnWithDefaultValue('weeztix_order_utm_term', 'string');
    weeztixOrderCreated = this.column<Temporal.ZonedDateTime>('weeztix_order_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixOrderUpdated = this.column<Temporal.ZonedDateTime>('weeztix_order_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixOrderUpdatedManual = this.columnWithDefaultValue('weeztix_order_updated_manual', 'boolean');
    weeztixOrderDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('weeztix_order_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    weeztixOrderManualUpdate = this.columnWithDefaultValue('weeztix_order_manual_update', 'boolean');

    constructor() {
        super('weeztix_orders');
    }
}

export const tWeeztixOrders = new WeeztixOrdersTable();
