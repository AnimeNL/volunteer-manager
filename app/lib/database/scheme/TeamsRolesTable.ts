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

export class TeamsRolesTable extends Table<DBConnection, 'TeamsRolesTable'> {
    teamId = this.column('team_id', 'int');
    roleId = this.column('role_id', 'int');
    roleDefault = this.columnWithDefaultValue('role_default', 'boolean');

    constructor() {
        super('teams_roles');
    }
}

export const tTeamsRoles = new TeamsRolesTable();
