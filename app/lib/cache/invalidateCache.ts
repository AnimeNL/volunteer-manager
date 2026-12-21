// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CacheType } from './CacheDescriptors';
import type { InvalidationArgs, InvalidationScope, ResolvedInvalidationContext }
    from './InvalidationScopes';
import { Cache } from './Cache';
import { expandInvalidationScopes } from './InvalidationScopes';

import { kCacheDescriptor } from './CacheDescriptors';

/**
 * Resolves the missing half of an `{ id, slug }` pair purely from in-memory caches (`UrlSlugs` and
 * the given entity cache) without issuing database queries.
 */
function resolveEntityIdentity(
    slugKey: 'event' | 'team', entityCacheName: 'EventCache' | 'TeamCache',
    id?: number, slug?: string): { id?: number; slug?: string }
{
    let resolvedId = id;
    let resolvedSlug = slug;

    if (resolvedId !== undefined && !resolvedSlug) {
        const slugCache = Cache.getInstance('UrlSlugs');
        const slugKeyParam = slugKey === 'event' ? { event: resolvedId } : { team: resolvedId };
        resolvedSlug = slugCache.get(slugKeyParam) ?? undefined;

        if (!resolvedSlug) {
            const entityCache = Cache.getInstance(entityCacheName);
            for (const [ cachedSlug, cachedEntity ] of entityCache.entries()) {
                if (cachedEntity?.id === resolvedId) {
                    resolvedSlug = cachedSlug;
                    break;
                }
            }
        }
    } else if (resolvedSlug && resolvedId === undefined) {
        const cachedEntity = Cache.getInstance(entityCacheName).get(resolvedSlug);
        if (cachedEntity) {
            resolvedId = cachedEntity.id;
        } else {
            for (const [ params, cachedSlug ] of Cache.getInstance('UrlSlugs').entries()) {
                if (cachedSlug !== resolvedSlug)
                    continue;

                if (slugKey === 'event' && 'event' in params) {
                    resolvedId = params.event;
                    break;
                }
                if (slugKey === 'team' && 'team' in params) {
                    resolvedId = params.team;
                    break;
                }
            }
        }
    }

    return { id: resolvedId, slug: resolvedSlug };
}

/**
 * Normalizes raw caller parameters into a `ResolvedInvalidationContext` before any caches are
 * evicted so all handlers receive consistent IDs, slugs, and user ID lists.
 */
function buildResolvedContext(rawParams: Record<string, any> | undefined)
    : ResolvedInvalidationContext
{
    if (!rawParams)
        return {};

    const { id: eventId, slug: eventSlug } = resolveEntityIdentity(
        'event', 'EventCache', rawParams.eventId, rawParams.eventSlug);
    const { id: teamId, slug: teamSlug } = resolveEntityIdentity(
        'team', 'TeamCache', rawParams.teamId, rawParams.teamSlug);

    let userIds: readonly number[] | undefined;
    if (rawParams.userIds !== undefined)
        userIds = [ ...rawParams.userIds ];
    else if (rawParams.userId !== undefined)
        userIds = [ rawParams.userId ];

    return {
        accountId: rawParams.accountId,
        activityId: rawParams.activityId,
        areaId: rawParams.areaId,
        categoryId: rawParams.categoryId,
        contentCreated: rawParams.contentCreated,
        contentId: rawParams.contentId,
        contentType: rawParams.type,
        eventId,
        eventSlug,
        festivalId: rawParams.festivalId,
        keys: rawParams.keys,
        locationId: rawParams.locationId,
        previousSlug: rawParams.previousSlug,
        purchaseId: rawParams.purchaseId,
        roleId: rawParams.roleId,
        shiftId: rawParams.shiftId,
        teamId,
        teamSlug,
        ticketProvider: rawParams.provider,
        ticketTarget: rawParams.target,
        userId: rawParams.userId,
        userIds,
    };
}

/**
 * Invalidates all caches affected by the domain mutation described by `scope` and `params`.
 *
 * Scopes are expanded transitively through `kScopeImplications` (from most specific to least
 * specific). Each cache descriptor declaring a matching handler executes at most once, using its
 * most specific matching handler.
 */
export function invalidateCache<Scope extends InvalidationScope>(
    scope: Scope, ...args: InvalidationArgs<Scope>): void
{
    const context = buildResolvedContext(args[0] as Record<string, any> | undefined);
    const scopes = expandInvalidationScopes(scope);

    for (const cacheName of Object.keys(kCacheDescriptor) as CacheType[]) {
        const policy = kCacheDescriptor[cacheName].invalidation;
        if (typeof policy === 'string')
            continue;

        for (const activeScope of scopes) {
            const handler = policy[activeScope];
            if (!handler)
                continue;

            const cache = Cache.getInstance(cacheName);
            if (handler === 'clear')
                cache.clear();
            else
                handler(cache as any, context);

            break;
        }
    }
}
