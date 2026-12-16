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

export const kLocationType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

export type LocationType = keyof typeof kLocationType;

export class ActivitiesLocationsTable extends Table<DBConnection, 'ActivitiesLocationsTable'> {
    locationId = this.primaryKey('location_id', 'int');
    locationFestivalId = this.primaryKey('location_festival_id', 'int');
    locationType = this.column<LocationType>('location_type', 'enum', 'LocationType');
    locationName = this.column('location_name', 'string');
    locationDisplayName = this.optionalColumnWithDefaultValue('location_display_name', 'string');
    locationPolygon = this.optionalColumnWithDefaultValue('location_polygon', 'string');
    locationAreaId = this.column('location_area_id', 'int');
    locationCreated = this.column<Temporal.ZonedDateTime>('location_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    locationUpdated = this.column<Temporal.ZonedDateTime>('location_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    locationDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('location_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('activities_locations');
    }
}

export const tActivitiesLocations = new ActivitiesLocationsTable();
