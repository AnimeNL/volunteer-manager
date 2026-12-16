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

export class UsersEventsPreferencesAvailabilityTable extends Table<DBConnection, 'UsersEventsPreferencesAvailabilityTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    teamId = this.column('team_id', 'int');
    preferenceVersion = this.column<Temporal.ZonedDateTime>('preference_version', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    preferenceVersionIsLatest = this.column('preference_version_is_latest', 'boolean');
    preferenceVersionUserId = this.column('preference_version_user_id', 'int');
    availabilityBuildUpTearDown = this.optionalColumnWithDefaultValue('availability_build_up_tear_down', 'string');
    availabilityExceptions = this.optionalColumnWithDefaultValue('availability_exceptions', 'string');
    availabilityFullyAvailable = this.column('availability_fully_available', 'boolean');
    availabilityHours = this.column('availability_hours', 'int');
    availabilityTimeslots = this.optionalColumnWithDefaultValue('availability_timeslots', 'string');
    availabilityTimingStart = this.column('availability_timing_start', 'int');
    availabilityTimingEnd = this.column('availability_timing_end', 'int');
    availabilityRemarks = this.optionalColumnWithDefaultValue('availability_remarks', 'string');

    constructor() {
        super('users_events_preferences_availability');
    }
}

export const tUsersEventsPreferencesAvailability = new UsersEventsPreferencesAvailabilityTable();
