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

export class UsersEventsFavouritesTable extends Table<DBConnection, 'UsersEventsFavouritesTable'> {
    userId = this.column('user_id', 'int');
    eventId = this.column('event_id', 'int');
    activityId = this.column('activity_id', 'int');

    constructor() {
        super('users_events_favourites');
    }
}

export const tUsersEventsFavourites = new UsersEventsFavouritesTable();
