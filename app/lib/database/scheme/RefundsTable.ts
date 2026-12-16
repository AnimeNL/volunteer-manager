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

export class RefundsTable extends Table<DBConnection, 'RefundsTable'> {
    userId = this.primaryKey('user_id', 'int');
    eventId = this.primaryKey('event_id', 'int');
    refundConfirmed = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('refund_confirmed', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    refundConfirmedBy = this.optionalColumnWithDefaultValue('refund_confirmed_by', 'int');

    constructor() {
        super('refunds');
    }
}

export const tRefunds = new RefundsTable();
