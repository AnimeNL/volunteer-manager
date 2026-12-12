// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import type { Metadata } from 'next';
import { connection } from 'next/server';

import type { CachedEvent } from '@lib/cache';
import { getEvent } from '@lib/cache';
import { getEventState } from '@lib/event';
import { getUnrestrictedKnowledgeCategoryTitle } from '../knowledge/knowledgeData';
import { parsePositiveId } from './format';
import { parseVendorTeam } from '../vendors/vendorPresentation';

import { kActivityType } from '@lib/database/Types';
import { kVendorTitles } from '../vendors/vendorPresentation';

/**
 * Fallback application title appended when an event short name cannot be resolved.
 */
const kFallbackEventName = 'AnimeCon';

/**
 * Loads a public program entity label using `select` for a positive numeric `value`.
 */
async function resolveProgramEntity(
    value: string,
    event: CachedEvent | undefined,
    select: (eventState: NonNullable<Awaited<ReturnType<typeof getEventState>>>, id: number) =>
        string | null): Promise<string | null>
{
    const id = parsePositiveId(value);
    if (!id || !event)
        return null;

    const eventState = await getEventState(event);
    return eventState ? select(eventState, id) : null;
}

/**
 * Resolvers that obtain a human-readable entity label for schedule portal metadata generation.
 */
const kEntityResolvers = {
    activity: (value: string, event: CachedEvent | undefined) =>
        resolveProgramEntity(value, event, (state, id) => {
            const activity = state.program.getActivity(id);
            return activity?.type === kActivityType.Program && activity.visible
                ? activity.title
                : null;
        }),
    area: (value: string, event: CachedEvent | undefined) =>
        resolveProgramEntity(value, event, (state, id) => {
            const area = state.program.getArea(id);
            return area?.type === kActivityType.Program ? area.name : null;
        }),
    category: async (value: string, event: CachedEvent | undefined) => {
        const categoryId = parsePositiveId(value);
        return categoryId && event
            ? await getUnrestrictedKnowledgeCategoryTitle(event.id, categoryId)
            : null;
    },
    event: async (slug: string, event: CachedEvent | undefined) =>
        event?.slug === slug ? event.shortName : null,
    location: (value: string, event: CachedEvent | undefined) =>
        resolveProgramEntity(value, event, (state, id) => {
            const location = state.program.getLocation(id);
            return location?.type === kActivityType.Program ? location.name : null;
        }),
    vendor: async (team: string) => {
        const vendorTeam = parseVendorTeam(team);
        return vendorTeam ? kVendorTitles[vendorTeam] : null;
    },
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

    const entry = Object.entries(component)[0] as [ EntityType, string ] | undefined;
    if (!entry)
        return undefined;

    const [ key, paramName ] = entry;
    const rawValue = params?.[paramName];
    if (typeof rawValue !== 'string' || !rawValue)
        return undefined;

    const resolved = await kEntityResolvers[key](rawValue, event);
    return resolved ?? (key === 'event' ? kFallbackEventName : undefined);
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
