// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import type { MapPolygon } from '@lib/map';
import type { ScheduleProgram } from '@lib/event';
import { Header } from '../components/Header';
import { MapBackButton } from './MapBackButton';
import { Page } from '../components/Page';
import { ScheduleMapViewer } from './ScheduleMapViewer';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getSchedulePath } from '../lib/navigationTypes';
import { parsePositiveId, pluralize } from '../lib/format';
import { requireScheduleAccess } from '../lib/access';

/**
 * Resolved map header metadata and highlight polygons for a `/map` query.
 */
interface MapTarget {
    description: string;
    focusKey: string;
    parentPolygon?: MapPolygon;
    polygons: MapPolygon[];
    title: string;
}

function resolveSingleParam(value: string | string[] | undefined): number | undefined {
    const raw = Array.isArray(value) ? value[0] : value;
    return raw ? parsePositiveId(raw) : undefined;
}

function resolveActivityMapTarget(
    program: ScheduleProgram,
    activityId: number,
    eventShortName: string): MapTarget | undefined
{
    const activity = program.getActivity(activityId);
    if (!activity)
        return undefined;

    const seenLocationIds = new Set<number>();
    const locationNames: string[] = [];
    const polygons: MapPolygon[] = [];

    for (const slot of program.getTimeslotsForActivity(activityId)) {
        if (seenLocationIds.has(slot.locationId))
            continue;

        seenLocationIds.add(slot.locationId);
        const location = program.getLocation(slot.locationId);
        if (!location)
            continue;

        locationNames.push(location.name);
        if (location.polygon)
            polygons.push(location.polygon);
    }

    const description = locationNames.length === 1
        ? locationNames[0]
        : (locationNames.length > 1
            ? pluralize(locationNames.length, 'location')
            : eventShortName);

    return { description, focusKey: `event:${activityId}`, polygons, title: activity.title };
}

function resolveMapTarget(
    program: ScheduleProgram | undefined,
    eventShortName: string,
    searchParams: Record<string, string | string[] | undefined>): MapTarget
{
    const fallback: MapTarget = {
        description: eventShortName,
        focusKey: 'overview',
        polygons: [],
        title: 'Festival map',
    };

    if (!program)
        return fallback;

    const locationId = resolveSingleParam(searchParams.location);
    const location = locationId ? program.getLocation(locationId) : undefined;
    if (location) {
        const area = program.getArea(location.areaId);
        return {
            description: area?.name ?? eventShortName,
            focusKey: `location:${location.id}`,
            parentPolygon: area?.polygon,
            polygons: location.polygon ? [ location.polygon ] : [],
            title: location.name,
        };
    }

    const areaId = resolveSingleParam(searchParams.area);
    const area = areaId ? program.getArea(areaId) : undefined;
    if (area) {
        return {
            description: pluralize(program.getLocations(area.id).length, 'location'),
            focusKey: `area:${area.id}`,
            polygons: area.polygon ? [ area.polygon ] : [],
            title: area.name,
        };
    }

    const activityId = resolveSingleParam(searchParams.event);
    const activityTarget = activityId
        ? resolveActivityMapTarget(program, activityId, eventShortName)
        : undefined;

    return activityTarget ?? fallback;
}

/**
 * Interactive festival map route for the schedule portal. Supports optional `?area=`, `?location=`,
 * and `?event=` query parameters to focus and subtly highlight the corresponding polygon(s).
 */
export default async function ScheduleMapPage(props: PageProps<'/schedule/[event]/map'>) {
    const [ { event: eventSlug }, searchParams ] = await Promise.all([
        props.params,
        props.searchParams,
    ]);

    const { event, eventState } = await requireScheduleAccess(eventSlug);
    if (!event.mapUrl)
        notFound();

    const target = resolveMapTarget(eventState?.scheduleProgram, event.shortName, searchParams);
    const fallbackHref = getSchedulePath(event.slug, '/areas');

    return (
        <Page
            edgeToEdge
            header={
                <Header
                    description={target.description}
                    leading={ <MapBackButton fallbackHref={fallbackHref} /> }
                    title={target.title} />
            }>
            <ScheduleMapViewer
                alt={`${event.shortName} festival map`}
                focusKey={target.focusKey}
                mapUrl={event.mapUrl}
                parentPolygon={target.parentPolygon}
                polygons={target.polygons} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Map', { event: 'event' });
