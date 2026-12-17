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

export class PermissionsTable extends Table<DBConnection, 'PermissionsTable'> {
    permissionId = this.primaryKey('permission_id', 'string');
    permissionName = this.column('permission_name', 'string');
    permissionDescription = this.column('permission_description', 'string');
    permissionOperations = this.optionalColumnWithDefaultValue('permission_operations', 'string');
    permissionWarning = this.column('permission_warning', 'boolean');
    permissionRequirePasskey = this.columnWithDefaultValue('permission_require_passkey', 'boolean');

    constructor() {
        super('permissions');
    }
}

export const tPermissions = new PermissionsTable();
