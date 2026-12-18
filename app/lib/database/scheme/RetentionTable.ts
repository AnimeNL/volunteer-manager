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

export const kRetentionStatus = {
    Contacting: 'Contacting',
    Declined: 'Declined',
} as const;

const kRetentionStatusType = EnumType.of('RetentionStatus', Object.values(kRetentionStatus));

export type RetentionStatus = keyof typeof kRetentionStatus;

export class RetentionTable extends Table<DBConnection, 'RetentionTable'> {
    userId = this.primaryKey('user_id', 'int');
    eventId = this.primaryKey('event_id', 'int');
    teamId = this.primaryKey('team_id', 'int');
    retentionStatus = this.optionalColumnWithDefaultValue('retention_status', kRetentionStatusType);
    retentionAssigneeId = this.optionalColumnWithDefaultValue('retention_assignee_id', 'int');
    retentionNotes = this.optionalColumnWithDefaultValue('retention_notes', 'string');

    constructor() {
        super('retention');
    }
}

export const tRetention = new RetentionTable();
