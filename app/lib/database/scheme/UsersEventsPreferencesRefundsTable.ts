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

const kRefundTicketNumberAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_ticket_number',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundTicketNumber',
});

const kRefundAccountIbanAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_iban',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundAccountIban',
    anonymizedLabel: '(anonymized)',
});

const kRefundAccountNameAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundAccountName',
    anonymizedLabel: '(anonymized)',
});

export class UsersEventsPreferencesRefundsTable extends Table<DBConnection, 'UsersEventsPreferencesRefundsTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    preferenceVersion = this.column<Temporal.ZonedDateTime>('preference_version', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    preferenceVersionIsLatest = this.column('preference_version_is_latest', 'boolean');
    preferenceVersionUserId = this.column('preference_version_user_id', 'int');
    refundTicketNumber = this.optionalColumnWithDefaultValue<string>('refund_ticket_number', 'custom', 'EncryptedUsersEventsPreferencesRefundsRefundTicketNumber', kRefundTicketNumberAdapter);
    refundAccountIban = this.column<string>('refund_account_iban', 'custom', 'EncryptedUsersEventsPreferencesRefundsRefundAccountIban', kRefundAccountIbanAdapter);
    refundAccountName = this.column<string>('refund_account_name', 'custom', 'EncryptedUsersEventsPreferencesRefundsRefundAccountName', kRefundAccountNameAdapter);

    constructor() {
        super('users_events_preferences_refunds');
    }
}

export const tUsersEventsPreferencesRefunds = new UsersEventsPreferencesRefundsTable();
