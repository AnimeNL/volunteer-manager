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
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export class EnvironmentsEventsTable extends Table<DBConnection, 'EnvironmentsEventsTable'> {
    environmentId = this.column('environment_id', 'int');
    eventId = this.column('event_id', 'int');
    environmentAcceptApplicationsStart = this.optionalColumnWithDefaultValue('environment_accept_applications_start', UtcZonedDateTimeType);
    environmentAcceptApplicationsEnd = this.optionalColumnWithDefaultValue('environment_accept_applications_end', UtcZonedDateTimeType);
    environmentPublishContentStart = this.optionalColumnWithDefaultValue('environment_publish_content_start', UtcZonedDateTimeType);
    environmentPublishContentEnd = this.optionalColumnWithDefaultValue('environment_publish_content_end', UtcZonedDateTimeType);
    environmentPublishPortalStart = this.optionalColumnWithDefaultValue('environment_publish_portal_start', UtcZonedDateTimeType);
    environmentPublishPortalEnd = this.optionalColumnWithDefaultValue('environment_publish_portal_end', UtcZonedDateTimeType);

    constructor() {
        super('environments_events');
    }
}

export const tEnvironmentsEvents = new EnvironmentsEventsTable();
