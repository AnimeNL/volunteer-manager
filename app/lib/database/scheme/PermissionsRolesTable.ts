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

export class PermissionsRolesTable extends Table<DBConnection, 'PermissionsRolesTable'> {
    permissionRoleId = this.primaryKey('permission_role_id', 'string');
    permissionRoleName = this.column('permission_role_name', 'string');
    permissionRoleDescription = this.column('permission_role_description', 'string');
    permissionRoleGrants = this.optionalColumnWithDefaultValue('permission_role_grants', 'string');
    permissionRoleRevokes = this.optionalColumnWithDefaultValue('permission_role_revokes', 'string');

    constructor() {
        super('permissions_roles');
    }
}

export const tPermissionsRoles = new PermissionsRolesTable();
