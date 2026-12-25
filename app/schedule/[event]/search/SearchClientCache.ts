// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { SearchIndexPayload } from './searchTypes';
import { SearchEngine } from './SearchEngine';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Error category returned when fetching the schedule search index fails with no cached fallback.
 */
export type SearchLoadError = 'offline' | 'unauthorized' | 'unavailable';

interface SearchLoadResult {
    engine?: SearchEngine;
    error?: SearchLoadError;
}

interface CachedSearchEntry {
    engine: SearchEngine;
    etag?: string;
    fetchedAt: number;
    hasTicket: boolean;
    payload: SearchIndexPayload;
}

/**
 * Client-side cache and ETag-revalidating fetcher for compiled per-event `SearchEngine` instances.
 */
export class SearchClientCache {
    static #instance?: SearchClientCache;

    readonly #entries = new Map<string, CachedSearchEntry>();
    readonly #inFlight = new Map<string, Promise<SearchLoadResult>>();
    #generation = 0;

    /**
     * Returns the shared singleton cache used across the schedule portal shell.
     */
    static getInstance(): SearchClientCache {
        if (!SearchClientCache.#instance)
            SearchClientCache.#instance = new SearchClientCache();

        return SearchClientCache.#instance;
    }

    /**
     * Clears all cached search engines and in-flight requests (e.g. on sign-out).
     */
    clear(): void {
        this.#generation++;
        this.#entries.clear();
        this.#inFlight.clear();
    }

    /**
     * Returns the cached `SearchEngine` for `eventSlug`, recompiling synchronously if the
     * layout-supplied `hasTicket` flag changed.
     */
    get(eventSlug: string, hasTicket: boolean): SearchEngine | undefined {
        const entry = this.#entries.get(eventSlug);
        if (!entry)
            return undefined;

        if (entry.hasTicket !== hasTicket) {
            entry.engine = new SearchEngine(entry.payload, eventSlug, { hasTicket });
            entry.hasTicket = hasTicket;
        }

        return entry.engine;
    }

    /**
     * Ensures a compiled `SearchEngine` is available for `eventSlug`, returning a fresh cached
     * copy immediately or revalidating with `If-None-Match` once `checkInRateSeconds` elapses.
     */
    ensure(params: {
        checkInRateSeconds: number;
        eventSlug: string;
        hasTicket: boolean;
    }): Promise<SearchLoadResult> {
        const { checkInRateSeconds, eventSlug, hasTicket } = params;
        const ttlMs = Math.max(5, checkInRateSeconds) * 1000;
        const existing = this.#entries.get(eventSlug);

        if (existing && Date.now() - existing.fetchedAt < ttlMs)
            return Promise.resolve({ engine: this.get(eventSlug, hasTicket) });

        const inFlight = this.#inFlight.get(eventSlug);
        if (inFlight)
            return inFlight;

        const promise = this.#fetch({ eventSlug, existing, hasTicket }).finally(() => {
            if (this.#inFlight.get(eventSlug) === promise)
                this.#inFlight.delete(eventSlug);
        });

        this.#inFlight.set(eventSlug, promise);
        return promise;
    }

    async #fetch(params: {
        eventSlug: string;
        existing?: CachedSearchEntry;
        hasTicket: boolean;
    }): Promise<SearchLoadResult> {
        const { eventSlug, existing, hasTicket } = params;
        const generation = this.#generation;
        let responseReceived = false;

        try {
            const response = await fetch(getSchedulePath(eventSlug, '/search'), {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: existing?.etag ? { 'If-None-Match': existing.etag } : undefined,
            });
            responseReceived = true;

            if (generation !== this.#generation)
                return {};

            if (response.status === 304 && existing) {
                existing.fetchedAt = Date.now();
                return { engine: this.get(eventSlug, hasTicket) };
            }

            if (response.status === 401 || response.status === 403) {
                this.#entries.delete(eventSlug);
                return { error: 'unauthorized' };
            }

            if (response.status === 404) {
                this.#entries.delete(eventSlug);
                return { error: 'unavailable' };
            }

            if (!response.ok) {
                const fallback = this.get(eventSlug, hasTicket);
                return fallback ? { engine: fallback } : { error: 'unavailable' };
            }

            const payload = await response.json() as SearchIndexPayload;
            if (generation !== this.#generation)
                return {};

            const engine = new SearchEngine(payload, eventSlug, { hasTicket });
            this.#entries.set(eventSlug, {
                engine,
                etag: response.headers.get('etag') ?? undefined,
                fetchedAt: Date.now(),
                hasTicket,
                payload,
            });

            return { engine };
        } catch {
            if (generation !== this.#generation)
                return {};

            const fallback = this.get(eventSlug, hasTicket);
            if (fallback)
                return { engine: fallback };

            return { error: responseReceived ? 'unavailable' : 'offline' };
        }
    }
}
