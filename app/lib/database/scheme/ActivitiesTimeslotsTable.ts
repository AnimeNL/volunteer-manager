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

export const kTimeslotType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

export type TimeslotType = keyof typeof kTimeslotType;

export class ActivitiesTimeslotsTable extends Table<DBConnection, 'ActivitiesTimeslotsTable'> {
    activityId = this.column('activity_id', 'int');
    timeslotId = this.column('timeslot_id', 'int');
    timeslotType = this.column<TimeslotType>('timeslot_type', 'enum', 'TimeslotType');
    timeslotStartTime = this.column<Temporal.ZonedDateTime>('timeslot_start_time', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    timeslotEndTime = this.column<Temporal.ZonedDateTime>('timeslot_end_time', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    timeslotLocationId = this.column('timeslot_location_id', 'int');
    timeslotCreated = this.column<Temporal.ZonedDateTime>('timeslot_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    timeslotUpdated = this.column<Temporal.ZonedDateTime>('timeslot_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    timeslotDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('timeslot_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('activities_timeslots');
    }
}

export const tActivitiesTimeslots = new ActivitiesTimeslotsTable();
