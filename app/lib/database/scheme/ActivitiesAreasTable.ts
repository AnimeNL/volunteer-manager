// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// DO NOT EDIT:
//
// This file has been auto-generated from a database schema. Any changes will be overwritten.
// See scripts/ts-sql.build.mjs for more details.
//

import { EnumType } from 'ts-sql-query';
import { Table } from 'ts-sql-query/Table';

import type { DBConnection } from '../Connection';
import { UtcZonedDateTimeType } from '../TemporalTypeAdapter';

export const kAreaType = {
    Program: 'Program',
    Internal: 'Internal',
} as const;

const kAreaTypeType = EnumType.of('AreaType', Object.values(kAreaType));

export type AreaType = keyof typeof kAreaType;

export class ActivitiesAreasTable extends Table<DBConnection, 'ActivitiesAreasTable'> {
    areaId = this.primaryKey('area_id', 'int');
    areaFestivalId = this.primaryKey('area_festival_id', 'int');
    areaType = this.column('area_type', kAreaTypeType);
    areaName = this.column('area_name', 'string');
    areaDisplayName = this.optionalColumnWithDefaultValue('area_display_name', 'string');
    areaPolygon = this.optionalColumnWithDefaultValue('area_polygon', 'string');
    areaCreated = this.column('area_created', UtcZonedDateTimeType);
    areaUpdated = this.column('area_updated', UtcZonedDateTimeType);
    areaDeleted = this.optionalColumnWithDefaultValue('area_deleted', UtcZonedDateTimeType);

    constructor() {
        super('activities_areas');
    }
}

export const tActivitiesAreas = new ActivitiesAreasTable();
