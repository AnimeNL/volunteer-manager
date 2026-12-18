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
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export const kTimeslotType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

const kTimeslotTypeType = EnumType.of('TimeslotType', Object.values(kTimeslotType));

export type TimeslotType = keyof typeof kTimeslotType;

export class ActivitiesTimeslotsTable extends Table<DBConnection, 'ActivitiesTimeslotsTable'> {
    activityId = this.column('activity_id', 'int');
    timeslotId = this.column('timeslot_id', 'int');
    timeslotType = this.column('timeslot_type', kTimeslotTypeType);
    timeslotStartTime = this.column('timeslot_start_time', UtcZonedDateTimeType);
    timeslotEndTime = this.column('timeslot_end_time', UtcZonedDateTimeType);
    timeslotLocationId = this.column('timeslot_location_id', 'int');
    timeslotCreated = this.column('timeslot_created', UtcZonedDateTimeType);
    timeslotUpdated = this.column('timeslot_updated', UtcZonedDateTimeType);
    timeslotDeleted = this.optionalColumnWithDefaultValue('timeslot_deleted', UtcZonedDateTimeType);

    constructor() {
        super('activities_timeslots');
    }
}

export const tActivitiesTimeslots = new ActivitiesTimeslotsTable();
