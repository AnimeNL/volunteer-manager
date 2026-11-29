// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Metadata } from 'next';
import { cacheLife, cacheTag } from 'next/cache';

import { getEvent } from '@lib/cache';
import { parsePositiveId } from './format';
import { parseVendorTeam } from './vendorMetadata';
import db, { tActivities, tActivitiesAreas, tActivitiesLocations, tContentCategories }
    from '@lib/database';

import { kActivityType } from '@lib/database/Types';
import { kVendorTitles } from './vendorMetadata';

/**
 * Fallback application title appended when an event short name cannot be resolved.
 */
const kFallbackEventName = 'AnimeCon';

/**
 * Loads the cached short name for a published event identified by `slug`.
 */
async function resolveEventName(slug: string): Promise<string | null> {
    'use cache';
    cacheLife('minutes');
    cacheTag(`schedule-metadata:event:${slug}`);

    if (process.env.NEXT_PHASE === 'phase-production-build')
        return null;

    const event = await getEvent(slug);
    return event?.published ? event.shortName : null;
}

/**
 * Loads the cached display name for a program area identified by canonical numeric `areaId`.
 */
async function resolveCachedAreaName(areaId: number): Promise<string | null> {
    'use cache';
    cacheLife('minutes');
    cacheTag('schedule-program');

    if (process.env.NEXT_PHASE === 'phase-production-build')
        return null;

    return await db.selectFrom(tActivitiesAreas)
        .where(tActivitiesAreas.areaId.equals(areaId))
            .and(tActivitiesAreas.areaType.equals(kActivityType.Program))
            .and(tActivitiesAreas.areaDeleted.isNull())
        .selectOneColumn(tActivitiesAreas.areaDisplayName.valueWhenNull(tActivitiesAreas.areaName))
        .executeSelectNoneOrOne();
}

async function resolveAreaName(value: string): Promise<string | null> {
    const areaId = parsePositiveId(value);
    return areaId ? resolveCachedAreaName(areaId) : null;
}

/**
 * Loads the cached display name for a program location identified by canonical numeric `locationId`.
 */
async function resolveCachedLocationName(locationId: number): Promise<string | null> {
    'use cache';
    cacheLife('minutes');
    cacheTag('schedule-program');

    if (process.env.NEXT_PHASE === 'phase-production-build')
        return null;

    return await db.selectFrom(tActivitiesLocations)
        .where(tActivitiesLocations.locationId.equals(locationId))
            .and(tActivitiesLocations.locationType.equals(kActivityType.Program))
            .and(tActivitiesLocations.locationDeleted.isNull())
        .selectOneColumn(
            tActivitiesLocations.locationDisplayName.valueWhenNull(
                tActivitiesLocations.locationName))
        .executeSelectNoneOrOne();
}

async function resolveLocationName(value: string): Promise<string | null> {
    const locationId = parsePositiveId(value);
    return locationId ? resolveCachedLocationName(locationId) : null;
}

/**
 * Loads the cached title for a public program activity identified by canonical `activityId`.
 */
async function resolveCachedActivityTitle(activityId: number): Promise<string | null> {
    'use cache';
    cacheLife('minutes');
    cacheTag('schedule-program');

    if (process.env.NEXT_PHASE === 'phase-production-build')
        return null;

    return await db.selectFrom(tActivities)
        .where(tActivities.activityId.equals(activityId))
            .and(tActivities.activityType.equals(kActivityType.Program))
            .and(tActivities.activityVisible.equals(/* true= */ 1))
            .and(tActivities.activityDeleted.isNull())
        .selectOneColumn(tActivities.activityTitle)
        .executeSelectNoneOrOne();
}

async function resolveActivityTitle(value: string): Promise<string | null> {
    const activityId = parsePositiveId(value);
    return activityId ? resolveCachedActivityTitle(activityId) : null;
}

/**
 * Loads the cached title for an unrestricted Knowledge Base category identified by `categoryId`.
 */
async function resolveCachedCategoryTitle(categoryId: number): Promise<string | null> {
    'use cache';
    cacheLife('minutes');
    cacheTag('schedule-metadata:categories', `schedule-metadata:category:${categoryId}`);

    if (process.env.NEXT_PHASE === 'phase-production-build')
        return null;

    return await db.selectFrom(tContentCategories)
        .where(tContentCategories.categoryId.equals(categoryId))
            .and(tContentCategories.categoryRoles.equals(''))
            .and(tContentCategories.categoryTeams.equals(''))
            .and(tContentCategories.categoryDeleted.isNull())
        .selectOneColumn(tContentCategories.categoryTitle)
        .executeSelectNoneOrOne();
}

async function resolveCategoryTitle(value: string): Promise<string | null> {
    const categoryId = parsePositiveId(value);
    return categoryId ? resolveCachedCategoryTitle(categoryId) : null;
}

/**
 * Resolves the human-readable title for a vendor team route parameter.
 */
async function resolveVendorTitle(team: string): Promise<string | null> {
    const vendorTeam = parseVendorTeam(team);
    return vendorTeam ? kVendorTitles[vendorTeam] : null;
}

/**
 * Resolvers that obtain a human-readable entity label for schedule portal metadata generation.
 */
const kEntityResolvers = {
    activity: resolveActivityTitle,
    area: resolveAreaName,
    category: resolveCategoryTitle,
    event: resolveEventName,
    location: resolveLocationName,
    vendor: resolveVendorTitle,
} as const;

type EntityType = keyof typeof kEntityResolvers;

type EntityPathValue = {
    [K in EntityType]: { [P in K]: string };
}[EntityType];

type PathValue = string | EntityPathValue;

/**
 * Creates a Next.js `generateMetadata` function for a schedule portal page, modeled on
 * `app/admin/lib/generatePageMetadata.ts`. Entity labels are read through `'use cache'` helpers
 * without exposing sensitive data.
 */
export function createScheduleMetadataFn(...path: PathValue[]) {
    return (props: PageProps<any>) => generateScheduleMetadata(props, path);
}

async function resolvePathComponent(
    component: PathValue,
    params: Record<string, string | string[] | undefined> | undefined): Promise<string | undefined>
{
    if (typeof component === 'string')
        return component;

    for (const [ key, resolver ] of Object.entries(kEntityResolvers)) {
        const typedKey = key as EntityType;
        if (!(typedKey in component))
            continue;

        const paramName = (component as Record<EntityType, string>)[typedKey];
        const rawValue = params?.[paramName];
        const paramValue = typeof rawValue === 'string' ? rawValue : undefined;
        if (!paramValue)
            return undefined;

        const resolved = await resolver(paramValue);
        if (resolved)
            return resolved;

        return typedKey === 'event' ? kFallbackEventName : undefined;
    }

    return undefined;
}

async function generateScheduleMetadata(
    props: PageProps<any>, path: PathValue[]): Promise<Metadata>
{
    const needsParams = path.some(component => typeof component !== 'string');
    const params = needsParams ? await props.params : undefined;

    const segments = await Promise.all(
        path.map(component => resolvePathComponent(component, params)));

    const resolvedPath = segments.filter((segment): segment is string => !!segment);

    return {
        title: resolvedPath.join(' | ') || kFallbackEventName,
    };
}
