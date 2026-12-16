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

export class UsersSettingsTable extends Table<DBConnection, 'UsersSettingsTable'> {
    userId = this.column('user_id', 'int');
    settingName = this.column('setting_name', 'string');
    settingValue = this.column('setting_value', 'string');

    constructor() {
        super('users_settings');
    }
}

export const tUsersSettings = new UsersSettingsTable();
