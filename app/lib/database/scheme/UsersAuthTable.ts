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

export const kAuthType = {
    code: 'code',
    password: 'password',
    passkey: 'passkey',
} as const;

const kAuthTypeType = EnumType.of('AuthType', Object.values(kAuthType));

export type AuthType = keyof typeof kAuthType;

export class UsersAuthTable extends Table<DBConnection, 'UsersAuthTable'> {
    userId = this.column('user_id', 'int');
    authType = this.column('auth_type', kAuthTypeType);
    authValue = this.column('auth_value', 'string');

    constructor() {
        super('users_auth');
    }
}

export const tUsersAuth = new UsersAuthTable();
