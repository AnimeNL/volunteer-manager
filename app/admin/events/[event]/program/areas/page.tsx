// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import MapIcon from '@mui/icons-material/Map';

import type { Column, ExtractRowModel } from '@app/admin/components/DataTable';
import type { MapPolygon } from '@lib/map/MapPolygon';
import { HistorySection } from '../HistorySection';
import { MapPolygonCell, MapPolygonHeader } from '../MapPolygonCell';
import { AnPlanLinkCell, AnPlanLinkHeader, DisplayNameCell } from '../ProgramCells';
import { DataTable, createDataSource, kEventTransformer, withContext, withRowModel }
    from '@app/admin/components/DataTable';
import { LogBuilder } from '@lib/log';
import { ScheduleCache } from '@app/api/event/schedule/ScheduleCache';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { getAnPlanAreaUrl } from '@lib/AnPlan';
import { getEventState } from '@lib/event';
import { invalidateCache } from '@lib/cache';
import { parseMapPolygon } from '@lib/map/MapPolygon';
import { requireAuthenticationWithEvent } from '@lib/auth';
import db, { tActivitiesAreas, tActivitiesLogs } from '@lib/database';

import { kActivityType, kMutation, kMutationSeverity } from '@lib/database/Types';
import { kMapPolygonSchema } from '@lib/map/MapPolygon';

/**
 * Offset to use for internal Area IDs, to avoid overlap with AnPlan data.
 */
const kInternalAreaIdOffset = 1_000_000;

/**
 * Data source for areas configured for an event.
 */
const programAreasDataSource = createDataSource('admin/event/program/areas', withContext({
    /**
     * Event for which the areas are being obtained.
     */
    event: kEventTransformer,

}), withRowModel({
    /**
     * Unique ID of the area.
     */
    id: z.number(),

    /**
     * Original name of the area.
     */
    name: z.string().nonempty(),

    /**
     * Display name for the area, if customized.
     */
    displayName: z.string().nullish(),

    /**
     * Link to this area in AnPlan, when sourced externally.
     */
    anplanLink: z.string().optional(),

    /**
     * Normalised map polygon associated with this area, if any.
     */
    polygon: kMapPolygonSchema.optional(),

    /**
     * Whether the row is protected from deletion (AnPlan areas).
     */
    isProtected: z.boolean(),

}), {
    sortable: [ 'name', 'displayName' ],

    async authorize(operation, props, context) {
        await requireAuthenticationWithEvent(
            props.authenticationContext, context.event.slug,
            operation === 'read' ? undefined : 'event.settings');
    },

    async create(partialRow, props, context) {
        const festivalId = context.event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        if (!partialRow.displayName)
            return false;

        const highestInternalAreaId = await db.selectFrom(tActivitiesAreas)
            .where(tActivitiesAreas.areaId.greaterThan(kInternalAreaIdOffset))
            .selectOneColumn(tActivitiesAreas.areaId)
            .orderBy(tActivitiesAreas.areaId, 'desc').limit(1)
            .executeSelectNoneOrOne();

        const newInternalAreaId = (highestInternalAreaId ?? kInternalAreaIdOffset) + 1;

        const insertedRows = await db.insertInto(tActivitiesAreas)
            .set({
                areaId: newInternalAreaId,
                areaFestivalId: festivalId,
                areaType: kActivityType.Internal,
                areaName: partialRow.displayName,
                areaDisplayName: partialRow.displayName,
                areaCreated: db.currentZonedDateTime(),
                areaUpdated: db.currentZonedDateTime(),
            })
            .executeInsert();

        if (!insertedRows)
            return false;

        ScheduleCache.clear('program', festivalId);
        invalidateCache('event.program', { festivalId });

        await db.insertInto(tActivitiesLogs)
            .set({
                festivalId,
                areaId: newInternalAreaId,
                mutation: kMutation.Created,
                mutationSeverity: kMutationSeverity.Important,
                mutationUserId: props.user?.id,
                mutationDate: db.currentZonedDateTime(),
            })
            .executeInsert();

        LogBuilder.for('CreateProgramEntity')
            .withCondition(!!insertedRows)
            .withInitiatorUser(props.user)
            .record({
                event: context.event.shortName,
                entity: partialRow.displayName,
                entityType: 'area',
            });

        return true;
    },

    async delete(row, props, context) {
        const festivalId = context.event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        const affectedRows = await db.update(tActivitiesAreas)
            .set({
                areaDeleted: db.currentZonedDateTime(),
            })
            .where(tActivitiesAreas.areaFestivalId.equals(festivalId))
                .and(tActivitiesAreas.areaId.equals(row.id))
                .and(tActivitiesAreas.areaType.equals(kActivityType.Internal))
                .and(tActivitiesAreas.areaDeleted.isNull())
            .executeUpdate();

        if (!affectedRows)
            return false;

        ScheduleCache.clear('program', festivalId);
        invalidateCache('event.program', { festivalId });

        await db.insertInto(tActivitiesLogs)
            .set({
                festivalId,
                areaId: row.id,
                mutation: kMutation.Deleted,
                mutationSeverity: kMutationSeverity.Important,
                mutationUserId: props.user?.id,
                mutationDate: db.currentZonedDateTime(),
            })
            .executeInsert();

        LogBuilder.for('DeleteProgramEntity')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .record({
                event: context.event.shortName,
                entity: row.displayName || row.name,
                entityType: 'area',
            });

        return true;
    },

    async list(params, props, context) {
        const festivalId = context.event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        const areas = await db.selectFrom(tActivitiesAreas)
            .where(tActivitiesAreas.areaFestivalId.equals(festivalId))
                .and(tActivitiesAreas.areaDeleted.isNull())
                .and(tActivitiesAreas.areaName.containsInsensitiveIfValue(params.search).or(
                    tActivitiesAreas.areaDisplayName.containsInsensitiveIfValue(params.search)))
            .select({
                id: tActivitiesAreas.areaId,
                type: tActivitiesAreas.areaType,
                name: tActivitiesAreas.areaName,
                displayName: tActivitiesAreas.areaDisplayName,
                polygon: tActivitiesAreas.areaPolygon,
            })
            .orderBy(params.sort.field, params.sort.direction)
            .limit(params.page.limit)
                .offset(params.page.offset)
            .executeSelectPage();

        return {
            rowCount: areas.count,
            rows: areas.data.map(area => ({
                id: area.id,
                type: area.type,
                name: area.name,
                displayName: area.displayName,
                polygon: parseMapPolygon(area.polygon),
                anplanLink: area.id > kInternalAreaIdOffset
                    ? undefined
                    : getAnPlanAreaUrl(area.id),
                isProtected: area.type !== kActivityType.Internal,
            })),
        };
    },

    async update(row, previousRow, props, context) {
        const festivalId = context.event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        const affectedRows = await db.update(tActivitiesAreas)
            .set({
                areaName: !!row.displayName ? row.displayName : 'Unknown area',
                areaDisplayName: !!row.displayName ? row.displayName : null,
                areaUpdated: db.currentZonedDateTime(),
            })
            .where(tActivitiesAreas.areaFestivalId.equals(festivalId))
                .and(tActivitiesAreas.areaId.equals(row.id))
                .and(tActivitiesAreas.areaDeleted.isNull())
            .executeUpdate();

        if (!affectedRows)
            return false;

        ScheduleCache.clear('program', festivalId);
        invalidateCache('event.program', { festivalId });

        await db.insertInto(tActivitiesLogs)
            .set({
                festivalId,
                areaId: row.id,
                mutation: kMutation.Updated,
                mutationFields: 'display name',
                mutationSeverity: kMutationSeverity.Important,
                mutationUserId: props.user?.id,
                mutationDate: db.currentZonedDateTime(),
            })
            .executeInsert();

        LogBuilder.for('UpdateProgramEntity')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .record({
                event: context.event.shortName,
                entity: row.displayName || row.name,
                entityType: 'area',
            });

        return true;
    },
});

/**
 * The <ProgramAreasPage> component contains the areas that are part of the event's venue.
 */
export default async function ProgramAreasPage(
    props: PageProps<'/admin/events/[event]/program/areas'>)
{
    const { access, event } = await requireAuthenticationWithEvent(props);
    if (!event.integrations?.anPlanFestivalId)
        notFound();

    const eventState = await getEventState(event);
    const siblingPolygons: Record<number, MapPolygon> = {};
    for (const area of eventState?.program.getAreas() ?? []) {
        if (area.polygon)
            siblingPolygons[area.id] = area.polygon;
    }

    const canEdit = access.can('event.settings', { event: event.slug });

    const columns: Column<ExtractRowModel<typeof programAreasDataSource>>[] = [
        {
            field: 'anplanLink',
            headerName: '',
            align: 'center',
            headerAlign: 'center',
            sortable: false,
            width: 50,

            template: 'component',
            templateProps: {
                headerComponent: AnPlanLinkHeader,
                component: AnPlanLinkCell,
            },
        },
        {
            field: 'polygon',
            headerName: '',
            align: 'center',
            headerAlign: 'center',
            sortable: false,
            width: 50,

            template: 'component',
            templateProps: {
                headerComponent: MapPolygonHeader,
                component: MapPolygonCell,
                componentContext: {
                    canEdit,
                    eventSlug: event.slug,
                    kind: 'area',
                    mapUrl: event.mapUrl,
                    siblingPolygons,
                },
            },
        },
        {
            field: 'name',
            headerName: 'Area name',
            flex: 1,
            sortable: true,
        },
        {
            field: 'displayName',
            headerName: 'Display name',
            editable: true,
            sortable: true,
            flex: 1,

            editorProps: {
                required: true,
            },

            template: 'component',
            templateProps: {
                component: DisplayNameCell,
            },
        },
    ];

    return (
        <>
            <Section icon={ <MapIcon color="primary" /> } title="Areas"
                     breadcrumbs={[
                         { label: event.shortName, href: `/admin/events/${event.slug}` },
                         { label: 'Program', href: `/admin/events/${event.slug}/program` },
                         { label: 'Areas' },
                     ]}>
                <SectionIntroduction>
                    Areas configured for {event.shortName} in AnPlan.
                </SectionIntroduction>
            </Section>
            <Section noHeader tabs>
                <DataTable columns={columns} source={programAreasDataSource}
                           context={{ event: event.slug }}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           search="prominent" disableFooter pageSize={100}
                           protectedColumn="isProtected" subject="area"
                           listViewProps={{
                               primaryField: 'displayName',
                               secondaryField: 'name',
                           }} />
            </Section>
            <HistorySection event={event.slug} scope="areas" />
        </>
    );
}

export const generateMetadata =
    createGenerateMetadataFn('Areas', 'Program', { event: 'event' });
