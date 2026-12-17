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

export const kActivityType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

export type ActivityType = keyof typeof kActivityType;

const kActivityReportToEmailAdapter = createEncryptedColumnAdapter({
    table: 'activities',
    column: 'activity_report_to_email',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_ANPLAN',
    typeName: 'EncryptedActivitiesActivityReportToEmail',
});

const kActivityReportToNameAdapter = createEncryptedColumnAdapter({
    table: 'activities',
    column: 'activity_report_to_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_ANPLAN',
    typeName: 'EncryptedActivitiesActivityReportToName',
});

export class ActivitiesTable extends Table<DBConnection, 'ActivitiesTable'> {
    activityId = this.primaryKey('activity_id', 'int');
    activityFestivalId = this.column('activity_festival_id', 'int');
    activityType = this.column<ActivityType>('activity_type', 'enum', 'ActivityType');
    activityTitle = this.column('activity_title', 'string');
    activityDescription = this.optionalColumnWithDefaultValue('activity_description', 'string');
    activityDescriptionWeb = this.optionalColumnWithDefaultValue('activity_description_web', 'string');
    activityRules = this.optionalColumnWithDefaultValue('activity_rules', 'string');
    activityUrl = this.optionalColumnWithDefaultValue('activity_url', 'string');
    activityPrice = this.optionalColumnWithDefaultValue('activity_price', 'double');
    activityHelpNeeded = this.column('activity_help_needed', 'boolean');
    activityMaxVisitors = this.optionalColumnWithDefaultValue('activity_max_visitors', 'int');
    activityLocationId = this.optionalColumnWithDefaultValue('activity_location_id', 'int');
    activityReportToEmail = this.optionalColumnWithDefaultValue<string>('activity_report_to_email', 'custom', 'EncryptedActivitiesActivityReportToEmail', kActivityReportToEmailAdapter);
    activityReportToName = this.optionalColumnWithDefaultValue<string>('activity_report_to_name', 'custom', 'EncryptedActivitiesActivityReportToName', kActivityReportToNameAdapter);
    activityTypeAdultsOnly = this.column('activity_type_adults_only', 'boolean');
    activityVisible = this.column('activity_visible', 'boolean');
    activityVisibleReason = this.optionalColumnWithDefaultValue('activity_visible_reason', 'string');
    activityRequestAssignee = this.optionalColumnWithDefaultValue('activity_request_assignee', 'int');
    activityRequestNotes = this.optionalColumnWithDefaultValue('activity_request_notes', 'string');
    activityCreated = this.column<Temporal.ZonedDateTime>('activity_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    activityUpdated = this.column<Temporal.ZonedDateTime>('activity_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    activityDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('activity_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('activities');
    }
}

export const tActivities = new ActivitiesTable();
