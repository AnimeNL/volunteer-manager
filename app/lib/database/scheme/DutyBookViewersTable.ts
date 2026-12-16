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

export class DutyBookViewersTable extends Table<DBConnection, 'DutyBookViewersTable'> {
    dutyBookId = this.column('duty_book_id', 'int');
    dutyBookViewerUserId = this.column('duty_book_viewer_user_id', 'int');
    dutyBookViewerDate = this.columnWithDefaultValue<Temporal.ZonedDateTime>('duty_book_viewer_date', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('duty_book_viewers');
    }
}

export const tDutyBookViewers = new DutyBookViewersTable();
