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

const kParticipationDietaryAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_participation',
    column: 'participation_dietary',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_VOLUNTEERS',
    typeName: 'EncryptedUsersEventsPreferencesParticipationParticipationDietary',
});

export const kParticipationTshirtFit = {
    Regular: 'Regular',
    Girly: 'Girly',
} as const;

export type ParticipationTshirtFit = keyof typeof kParticipationTshirtFit;

export const kParticipationTshirtSize = {
    XS: 'XS',
    S: 'S',
    M: 'M',
    L: 'L',
    XL: 'XL',
    XXL: 'XXL',
    '3XL': '3XL',
    '4XL': '4XL',
} as const;

export type ParticipationTshirtSize = keyof typeof kParticipationTshirtSize;

export class UsersEventsPreferencesParticipationTable extends Table<DBConnection, 'UsersEventsPreferencesParticipationTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    preferenceVersion = this.column<Temporal.ZonedDateTime>('preference_version', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    preferenceVersionIsLatest = this.column('preference_version_is_latest', 'boolean');
    preferenceVersionUserId = this.column('preference_version_user_id', 'int');
    participationDietary = this.optionalColumnWithDefaultValue<string>('participation_dietary', 'custom', 'EncryptedUsersEventsPreferencesParticipationParticipationDietary', kParticipationDietaryAdapter);
    participationIncludeCreditReel = this.column('participation_include_credit_reel', 'boolean');
    participationIncludeSocialMedia = this.column('participation_include_social_media', 'boolean');
    participationTshirtFit = this.column<ParticipationTshirtFit>('participation_tshirt_fit', 'enum', 'ParticipationTshirtFit');
    participationTshirtSize = this.column<ParticipationTshirtSize>('participation_tshirt_size', 'enum', 'ParticipationTshirtSize');

    constructor() {
        super('users_events_preferences_participation');
    }
}

export const tUsersEventsPreferencesParticipation = new UsersEventsPreferencesParticipationTable();
