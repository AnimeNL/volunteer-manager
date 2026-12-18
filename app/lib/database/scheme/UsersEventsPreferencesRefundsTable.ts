// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { Table } from 'ts-sql-query';

import type { DBConnection } from '../Connection';
import { createEncryptedColumnType } from '../ColumnCrypto';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

const kRefundTicketNumberType = createEncryptedColumnType({
    table: 'users_events_preferences_refunds',
    column: 'refund_ticket_number',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundTicketNumber',
});

const kRefundAccountIbanType = createEncryptedColumnType({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_iban',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundAccountIban',
    anonymizedLabel: '(anonymized)',
});

const kRefundAccountNameType = createEncryptedColumnType({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: 'EncryptedUsersEventsPreferencesRefundsRefundAccountName',
    anonymizedLabel: '(anonymized)',
});

export class UsersEventsPreferencesRefundsTable extends Table<DBConnection, 'UsersEventsPreferencesRefundsTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    preferenceVersion = this.column('preference_version', UtcZonedDateTimeType);
    preferenceVersionIsLatest = this.column('preference_version_is_latest', 'boolean');
    preferenceVersionUserId = this.column('preference_version_user_id', 'int');
    refundTicketNumber = this.optionalColumnWithDefaultValue('refund_ticket_number', kRefundTicketNumberType);
    refundAccountIban = this.column('refund_account_iban', kRefundAccountIbanType);
    refundAccountName = this.column('refund_account_name', kRefundAccountNameType);

    constructor() {
        super('users_events_preferences_refunds');
    }
}

export const tUsersEventsPreferencesRefunds = new UsersEventsPreferencesRefundsTable();
