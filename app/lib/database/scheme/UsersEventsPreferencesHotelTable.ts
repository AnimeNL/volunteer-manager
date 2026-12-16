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

export class UsersEventsPreferencesHotelTable extends Table<DBConnection, 'UsersEventsPreferencesHotelTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    preferenceVersion = this.column<Temporal.ZonedDateTime>('preference_version', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    preferenceVersionIsLatest = this.column('preference_version_is_latest', 'boolean');
    preferenceVersionUserId = this.column('preference_version_user_id', 'int');
    hotelInterested = this.column('hotel_interested', 'boolean');
    hotelRoomId = this.optionalColumnWithDefaultValue('hotel_room_id', 'int');
    hotelRoomOccupants = this.optionalColumnWithDefaultValue('hotel_room_occupants', 'int');
    hotelRoomPreferences = this.optionalColumnWithDefaultValue('hotel_room_preferences', 'string');
    hotelCheckIn = this.optionalColumnWithDefaultValue<Temporal.PlainDate>('hotel_check_in', 'customLocalDate', 'PlainDate', TemporalTypeAdapter);
    hotelCheckOut = this.optionalColumnWithDefaultValue<Temporal.PlainDate>('hotel_check_out', 'customLocalDate', 'PlainDate', TemporalTypeAdapter);

    constructor() {
        super('users_events_preferences_hotel');
    }
}

export const tUsersEventsPreferencesHotel = new UsersEventsPreferencesHotelTable();
