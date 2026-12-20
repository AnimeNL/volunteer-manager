// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { EnumType, Table } from 'ts-sql-query';

import type { DBConnection } from '../Connection';
import { createEncryptedColumnType } from '../ColumnCrypto';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export const kRegistrationStatus = {
    Registered: 'Registered',
    Cancelled: 'Cancelled',
    Accepted: 'Accepted',
    Rejected: 'Rejected',
} as const;

const kRegistrationStatusType = EnumType.of('UsersEventsRegistrationStatus', Object.values(kRegistrationStatus));

export type RegistrationStatus = keyof typeof kRegistrationStatus;

const kRegistrationNotesType = createEncryptedColumnType({
    table: 'users_events',
    column: 'registration_notes',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_VOLUNTEERS',
    typeName: 'EncryptedUsersEventsRegistrationNotes',
});

export class UsersEventsTable extends Table<DBConnection, 'UsersEventsTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    teamId = this.column('team_id', 'int');
    roleId = this.column('role_id', 'int');
    registrationDate = this.optionalColumnWithDefaultValue('registration_date', UtcZonedDateTimeType);
    registrationStatus = this.columnWithDefaultValue('registration_status', kRegistrationStatusType);
    registrationOwnerId = this.optionalColumnWithDefaultValue('registration_owner_id', 'int');
    registrationNotes = this.optionalColumnWithDefaultValue('registration_notes', kRegistrationNotesType);
    hotelEligible = this.optionalColumnWithDefaultValue('hotel_eligible', 'boolean');
    trainingEligible = this.optionalColumnWithDefaultValue('training_eligible', 'boolean');
    availabilityEventLimit = this.optionalColumnWithDefaultValue('availability_event_limit', 'int');
    scheduleNotified = this.optionalColumnWithDefaultValue('schedule_notified', UtcZonedDateTimeType);
    scheduleNotificationsMuted = this.columnWithDefaultValue('schedule_notifications_muted', 'boolean');

    constructor() {
        super('users_events');
    }
}

export const tUsersEvents = new UsersEventsTable();
