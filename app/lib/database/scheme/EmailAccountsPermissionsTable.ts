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

export class EmailAccountsPermissionsTable extends Table<DBConnection, 'EmailAccountsPermissionsTable'> {
    emailAccountId = this.primaryKey('email_account_id', 'int');
    userId = this.primaryKey('user_id', 'int');
    permissionCreate = this.columnWithDefaultValue('permission_create', 'boolean');
    permissionRead = this.columnWithDefaultValue('permission_read', 'boolean');
    permissionUpdate = this.columnWithDefaultValue('permission_update', 'boolean');
    permissionDelete = this.columnWithDefaultValue('permission_delete', 'boolean');

    constructor() {
        super('email_accounts_permissions');
    }
}

export const tEmailAccountsPermissions = new EmailAccountsPermissionsTable();
