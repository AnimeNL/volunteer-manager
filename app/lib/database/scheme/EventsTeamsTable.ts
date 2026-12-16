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
import { TemporalTypeAdapter } from '../TemporalTypeAdapter';

export class EventsTeamsTable extends Table<DBConnection, 'EventsTeamsTable'> {
    eventId = this.column('event_id', 'int');
    teamId = this.column('team_id', 'int');
    teamTargetSize = this.column('team_target_size', 'int');
    teamMaximumSize = this.optionalColumnWithDefaultValue('team_maximum_size', 'int');
    enableTeam = this.columnWithDefaultValue('enable_team', 'boolean');
    whatsappLink = this.optionalColumnWithDefaultValue('whatsapp_link', 'string');
    teamAnnouncement = this.optionalColumnWithDefaultValue('team_announcement', 'string');
    teamAnnouncementUpdated = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('team_announcement_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('events_teams');
    }
}

export const tEventsTeams = new EventsTeamsTable();
