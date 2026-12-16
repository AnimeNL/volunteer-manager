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

export class LogsFormatTable extends Table<DBConnection, 'LogsFormatTable'> {
    logType = this.column('log_type', 'string');
    logTypeDeprecated = this.column('log_type_deprecated', 'boolean');
    logTypeVisible = this.column('log_type_visible', 'boolean');
    logFormat = this.optionalColumnWithDefaultValue('log_format', 'string');
    logFormatUpdated = this.column<Temporal.ZonedDateTime>('log_format_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('logs_format');
    }
}

export const tLogsFormat = new LogsFormatTable();
