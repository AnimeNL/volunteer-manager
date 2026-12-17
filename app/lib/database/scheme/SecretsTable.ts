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

const kSecretValueAdapter = createEncryptedColumnAdapter({
    table: 'secrets',
    column: 'secret_value',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_SECRETS',
    typeName: 'EncryptedSecretsSecretValue',
});

export class SecretsTable extends Table<DBConnection, 'SecretsTable'> {
    secretName = this.primaryKey('secret_name', 'string');
    secretValue = this.column<string>('secret_value', 'custom', 'EncryptedSecretsSecretValue', kSecretValueAdapter);
    secretUpdated = this.column<Temporal.ZonedDateTime>('secret_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('secrets');
    }
}

export const tSecrets = new SecretsTable();
