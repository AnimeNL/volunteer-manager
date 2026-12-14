// @ts-nocheck
// biome-ignore-all lint/style/useImportType: not feasible
/**
 * DO NOT EDIT:
 *
 * This file has been auto-generated from database schema using ts-sql-codegen.
 * Any changes will be overwritten.
 */
import { Table } from "ts-sql-query/Table";
import type { DBConnection } from "../Connection";
import {
    TemporalTypeAdapter,
} from "../TemporalTypeAdapter";

export const kAreaType = {
    Program: "Program",
    Internal: "Internal",
} as const;

export type AreaType = keyof typeof kAreaType;

export class ActivitiesAreasTable extends Table<DBConnection, 'ActivitiesAreasTable'> {
    areaId = this.column('area_id', 'int');
    areaFestivalId = this.column('area_festival_id', 'int');
    areaType = this.column<AreaType>('area_type', 'enum', 'AreaType');
    areaName = this.column('area_name', 'string');
    areaDisplayName = this.optionalColumnWithDefaultValue('area_display_name', 'string');
    areaPolygon = this.optionalColumnWithDefaultValue('area_polygon', 'string');
    areaCreated = this.column<Temporal.ZonedDateTime>('area_created', 'customLocalDateTime', 'dateTime', TemporalTypeAdapter);
    areaUpdated = this.column<Temporal.ZonedDateTime>('area_updated', 'customLocalDateTime', 'dateTime', TemporalTypeAdapter);
    areaDeleted = this.optionalColumnWithDefaultValue<Temporal.ZonedDateTime>('area_deleted', 'customLocalDateTime', 'dateTime', TemporalTypeAdapter);

    constructor() {
        super('activities_areas');
    }
}

export const tActivitiesAreas = new ActivitiesAreasTable();

