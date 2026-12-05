// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import type { Metadata } from 'next';
import { connection } from 'next/server';

import type { CachedEvent } from '@lib/cache';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { getUnrestrictedKnowledgeCategoryTitle } from './data/knowledgeData';
import { parsePositiveId } from './format';
import { parseVendorTeam } from './vendorMetadata';

import { kActivityType } from '@lib/database/Types';
import { kVendorTitles } from './vendorMetadata';

/**
 * Fallback application title appended when an event short name cannot be resolved.
 */
const kFallbackEventName = 'AnimeCon';

/**
 * Resolves the short name for a published event identified by `slug`.
 */
async function resolveEventName(
    slug: string, event: CachedEvent | undefined): Promise<string | null>
{
    if (event && event.slug === slug)
        return event.shortName;

    const loaded = await getEvent(slug);
    return loaded?.published ? loaded.shortName : null;
}

/**
 * Loads the display name for a program area identified by canonical numeric `areaId`.
 */
async function resolveAreaName(
    value: string, event: CachedEvent | undefined): Promise<string | null>
{
    const areaId = parsePositiveId(value);
    if (!areaId || !event)
        return null;

    const eventState = await getEventState(event);
    const area = eventState?.program.getArea(areaId);
    return area && area.type === kActivityType.Program ? area.name : null;
}

/**
 * Loads the display name for a program location identified by canonical numeric `locationId`.
 */
async function resolveLocationName(
    value: string, event: CachedEvent | undefined): Promise<string | null>
{
    const locationId = parsePositiveId(value);
    if (!locationId || !event)
        return null;

    const eventState = await getEventState(event);
    const location = eventState?.program.getLocation(locationId);
    return location && location.type === kActivityType.Program ? location.name : null;
}

/**
 * Loads the title for a public program activity identified by canonical `activityId`.
 */
async function resolveActivityTitle(
    value: string, event: CachedEvent | undefined): Promise<string | null>
{
    const activityId = parsePositiveId(value);
    if (!activityId || !event)
        return null;

    const eventState = await getEventState(event);
    const activity = eventState?.program.getActivity(activityId);
    return activity && activity.type === kActivityType.Program && activity.visible
        ? activity.title
        : null;
}

/**
 * Loads the title for an unrestricted Knowledge Base category identified by `categoryId`.
 */
async function resolveCategoryTitle(
    value: string, event: CachedEvent | undefined): Promise<string | null>
{
    const categoryId = parsePositiveId(value);
    if (!categoryId || !event)
        return null;

    return await getUnrestrictedKnowledgeCategoryTitle(event.id, categoryId);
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

interface ScheduleMetadataProps {
    params: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Creates a Next.js `generateMetadata` function for a schedule portal page, modeled on
 * `app/admin/lib/generatePageMetadata.ts`.
 */
export function createScheduleMetadataFn(...path: PathValue[]) {
    return (props: ScheduleMetadataProps) => generateScheduleMetadata(props, path);
}

async function resolvePathComponent(
    component: PathValue,
    params: Record<string, string | string[] | undefined> | undefined,
    event: CachedEvent | undefined): Promise<string | undefined>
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

        const resolved = await resolver(paramValue, event);
        if (resolved)
            return resolved;

        return typedKey === 'event' ? kFallbackEventName : undefined;
    }

    return undefined;
}

async function generateScheduleMetadata(
    props: ScheduleMetadataProps, path: PathValue[]): Promise<Metadata>
{
    const needsParams = path.some(component => typeof component !== 'string');
    if (needsParams)
        await connection();

    const params = needsParams ? await props.params : undefined;
    const eventSlug = typeof params?.event === 'string' ? params.event : undefined;
    const loadedEvent = eventSlug ? await getEvent(eventSlug) : undefined;
    const event = loadedEvent?.published ? loadedEvent : undefined;

    const segments = await Promise.all(
        path.map(component => resolvePathComponent(component, params, event)));

    const resolvedPath = segments.filter((segment): segment is string => !!segment);

    return {
        title: resolvedPath.join(' | ') || kFallbackEventName,
    };
}
