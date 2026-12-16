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

export const kAreaType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

export type AreaType = keyof typeof kAreaType;

export class ActivitiesAreasTable extends Table<DBConnection, 'ActivitiesAreasTable'> {
    areaId = this.primaryKey('area_id', 'int');
    areaFestivalId = this.primaryKey('area_festival_id', 'int');
    areaType = this.column<AreaType>('area_type', 'enum', 'AreaType');
    areaName = this.column('area_name', 'string');
    areaDisplayName = this.optionalColumnWithDefaultValue('area_display_name', 'string');
    areaPolygon = this.optionalColumnWithDefaultValue('area_polygon', 'string');
    areaCreated = this.column<Temporal.ZonedDateTime>('area_created', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    areaUpdated = this.column<Temporal.ZonedDateTime>('area_updated', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);
    areaDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('area_deleted', 'customLocalDateTime', 'ZonedDateTime', TemporalTypeAdapter);

    constructor() {
        super('activities_areas');
    }
}

export const tActivitiesAreas = new ActivitiesAreasTable();
