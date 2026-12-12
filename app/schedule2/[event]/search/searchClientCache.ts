// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { CompiledSearchIndex } from './searchEngine';
import type { SearchIndexPayload } from './searchTypes';
import { compileSearchIndex } from './searchEngine';
import { getSchedulePath } from '../lib/navigationTypes';

interface CachedSearchEntry {
    compiled: CompiledSearchIndex;
    etag?: string;
    fetchedAt: number;
    hasTicket: boolean;
    payload: SearchIndexPayload;
}

const kIndexCache = new Map<string, CachedSearchEntry>();
const kInFlightFetches = new Map<string, Promise<CompiledSearchIndex | undefined>>();

/**
 * Clears all cached client search indexes and in-flight requests (e.g. on sign-out).
 */
export function clearScheduleSearchCache(): void {
    kIndexCache.clear();
    kInFlightFetches.clear();
}

/**
 * Returns the cached compiled search index for `eventSlug`, recompiling synchronously if the
 * layout-supplied `hasTicket` flag changed.
 */
export function getCachedScheduleSearchIndex(
    eventSlug: string,
    hasTicket: boolean): CompiledSearchIndex | undefined
{
    const entry = kIndexCache.get(eventSlug);
    if (!entry)
        return undefined;

    if (entry.hasTicket !== hasTicket) {
        entry.compiled = compileSearchIndex(entry.payload, eventSlug, { hasTicket });
        entry.hasTicket = hasTicket;
    }

    return entry.compiled;
}

async function fetchSearchIndex(params: {
    eventSlug: string;
    existing?: CachedSearchEntry;
    hasTicket: boolean;
}): Promise<CompiledSearchIndex | undefined> {
    const { eventSlug, existing, hasTicket } = params;

    try {
        const response = await fetch(getSchedulePath(eventSlug, '/search'), {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: existing?.etag ? { 'If-None-Match': existing.etag } : undefined,
        });

        if (response.status === 304 && existing) {
            existing.fetchedAt = Date.now();
            return getCachedScheduleSearchIndex(eventSlug, hasTicket);
        }

        if (response.status === 401 || response.status === 403 || response.status === 404) {
            kIndexCache.delete(eventSlug);
            return undefined;
        }

        if (!response.ok)
            return getCachedScheduleSearchIndex(eventSlug, hasTicket);

        const payload = await response.json() as SearchIndexPayload;
        const compiled = compileSearchIndex(payload, eventSlug, { hasTicket });
        kIndexCache.set(eventSlug, {
            compiled,
            etag: response.headers.get('etag') ?? undefined,
            fetchedAt: Date.now(),
            hasTicket,
            payload,
        });

        return compiled;
    } catch {
        return getCachedScheduleSearchIndex(eventSlug, hasTicket);
    }
}

/**
 * Ensures a compiled search index is available for `eventSlug`, returning a fresh cached copy
 * immediately or revalidating with `If-None-Match` once the configured check-in cadence elapses.
 */
export function ensureScheduleSearchIndex(params: {
    checkInRateSeconds: number;
    eventSlug: string;
    hasTicket: boolean;
}): Promise<CompiledSearchIndex | undefined> {
    const { checkInRateSeconds, eventSlug, hasTicket } = params;
    const ttlMs = Math.max(5, checkInRateSeconds) * 1000;
    const existing = kIndexCache.get(eventSlug);

    if (existing && Date.now() - existing.fetchedAt < ttlMs)
        return Promise.resolve(getCachedScheduleSearchIndex(eventSlug, hasTicket));

    const inFlight = kInFlightFetches.get(eventSlug);
    if (inFlight)
        return inFlight;

    const promise = fetchSearchIndex({ eventSlug, existing, hasTicket }).finally(() => {
        kInFlightFetches.delete(eventSlug);
    });

    kInFlightFetches.set(eventSlug, promise);
    return promise;
}
