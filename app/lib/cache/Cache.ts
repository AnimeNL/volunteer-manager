// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CacheContents, CacheDescriptor, CacheParameters, CacheType } from './CacheDescriptors';
import { kCacheDescriptor } from './CacheDescriptors';

declare namespace globalThis {
    let animeConCacheStorage: Map<CacheType, CacheStore<any>> | undefined;
}

/**
 * Utility type representing the function to call when a cache has to be populated.
 */
type CachePopulateFn<T extends CacheType> =
    (params: CacheParameters<T>) => Promise<CacheContents<T> | null>;

/**
 * Metadata associated with a CacheEntry.
 */
interface CacheEntryMetadata {
    /**
     * Number of times this entry has been accessed.
     */
    accessCount: number;

    /**
     * Number of bytes stored in this cache entry.
     */
    bytes: number;

    /**
     * Timestamp, as a `performance.now()` monotonically increasing time, of the last access.
     */
    lastAccessTime: number;
}

/**
 * Interface representing an entry in the Cache.
 */
interface CacheEntry<T extends CacheType> extends Omit<CacheEntryMetadata, 'bytes'> {
    /**
     * Number of bytes stored in this cache entry, computed lazily when metadata is requested.
     */
    bytes: number | undefined;

    /**
     * Parameters with which this cache entry has been associated.
     */
    params: CacheParameters<T>;

    /**
     * Contents stored within this cache entry. May be `null`, but not `undefined`.
     */
    contents: CacheContents<T> | null;

    /**
     * Time at which this cache entry expires.
     */
    expiresAt: number | null;
}

/**
 * Tracks an active `getOrInsert()` population so concurrent misses coalesce and invalidations
 * prevent stale writes once the pending promise settles.
 */
interface InFlightEntry<T extends CacheType> {
    invalidated: boolean;
    params: CacheParameters<T>;
    promise: Promise<CacheContents<T> | null>;
}

/**
 * Shared per-cache storage retained across `Cache.getInstance()` wrappers.
 */
interface CacheStore<T extends CacheType> {
    entries: Map<string, CacheEntry<T>>;
    inFlight: Map<string, InFlightEntry<T>>;
}

/**
 * Checks whether `entryParams` matches a partial or primitive `delete()` selector.
 */
function matchesDeleteParams(entryParams: unknown, selector: unknown): boolean {
    if (typeof selector !== 'object' || selector === null)
        return entryParams === selector;

    return selector === entryParams || (
        typeof entryParams === 'object' && entryParams !== null &&
        Object.keys(selector).every(key =>
            (entryParams as Record<string, unknown>)[key] ===
                (selector as Record<string, unknown>)[key])
    );
}

/**
 * Serializes parameters to a stable string representation for map key storage.
 */
export function serializeParams(params: any): string {
    if (params === undefined || params === null)
        return '';

    if (typeof params !== 'object')
        return String(params);

    const sortedObj: Record<string, any> = {};
    for (const key of Object.keys(params).sort())
        sortedObj[key] = params[key];

    return JSON.stringify(sortedObj);
}

/**
 * Arguments expected by the cache accessors, i.e. `get()` and `has()`.
 */
type CacheAccessArgs<T extends CacheType> =
    [CacheParameters<T>] extends [undefined] ? [] : [ params: CacheParameters<T> ];

/**
 * Arguments expected by the cache deletion method, i.e. `delete()`.
 */
type CacheDeleteArgs<T extends CacheType> =
    [CacheParameters<T>] extends [undefined] ? [] : [ params: Partial<CacheParameters<T>> ];

/**
 * Arguments expected by the cache getter method, i.e. `getOrInsert()`.
 */
type CacheGetOrInsertArgs<T extends CacheType> = [CacheParameters<T>] extends [undefined]
    ? [ populateFn: CachePopulateFn<T>, skipCache?: boolean ]
    : [ params: CacheParameters<T>, populateFn: CachePopulateFn<T>, skipCache?: boolean ];

/**
 * Arguments expected by the cache setter method, i.e. `set()`.
 */
type CacheSetArgs<T extends CacheType> = [CacheParameters<T>] extends [undefined]
    ? [ contents: CacheContents<T> ]
    : [ params: CacheParameters<T>, contents: CacheContents<T> ];

/**
 * Text encoder used for byte size calculations.
 */
const kTextEncoder = new TextEncoder();

/**
 * Calculates the size of cache contents in bytes.
 */
function calculateByteSize(contents: any): number {
    if (contents === null || contents === undefined)
        return 0;

    if (contents instanceof Uint8Array || contents instanceof ArrayBuffer)
        return contents.byteLength;

    if (Buffer.isBuffer(contents))
        return contents.length;

    if (typeof contents.estimateByteSize === 'function')
        return contents.estimateByteSize();

    // Special-case React elements and thenables, as they may contain circular references and other
    // exceptional data such as non-awaited Next.js props.
    if (contents.$$typeof || typeof contents.then === 'function') {
        const jsonString = JSON.stringify(contents, (key, value) => {
            if (key === '_owner' || key === '_store' || key === 'ref') return undefined;
            if (typeof value === 'symbol') return value.toString();
            if (typeof value === 'function') return '[Function]';
            return value;
        });

        return kTextEncoder.encode(jsonString).length;
    }

    // Fall back to a regular stringification. This is inaccurate because of JSON serialisation
    // overhead, as well as considerations regarding V8 storing strings in UTF-16.
    try {
        const serialized = typeof contents === 'string' ? contents : JSON.stringify(contents);
        return kTextEncoder.encode(serialized).length;
    } catch {
        return 0;
    }
}

/**
 * The Volunteer Manager supports three kinds of data caches: permanent ones, that have to be
 * cleared manually. Expiration-based caches with a TTL for each entry in the cache, and finally
 * size-based caches with a maximum number of entries, which will be pruned by the LRU.
 *
 * Caches retain metadata on each entry in the cache for introspectability, such as the number of
 * times an entry has been accessed and the timestamp of the most recent access.
 *
 * Each data cache must be defined using a descriptor in CacheDescriptors.ts to ensure both type
 * safety, and well defined intented behaviour of the cache throughout the system.
 */
export class Cache<T extends CacheType> {
    /**
     * Retrieves all non-internal cache instances.
     */
    static getAll(): Cache<CacheType>[] {
        return Object.keys(kCacheDescriptor)
            .filter(type => !kCacheDescriptor[type as CacheType].internal)
            .map(type => Cache.getInstance(type as CacheType));
    }

    /**
     * Retrieves the cache with the given |name|. Will throw when an invalid |name| is given.
     */
    static getInstance<T extends CacheType>(type: T): Cache<T> {
        if (!Object.hasOwn(kCacheDescriptor, type))
            throw new Error(`Unknown cache type given: ${type}`);

        return new Cache(kCacheDescriptor[type]);
    }

    // ---------------------------------------------------------------------------------------------

    #descriptor: CacheDescriptor<T>;
    #entries: Map<string, CacheEntry<T>>;
    #inFlight: Map<string, InFlightEntry<T>>;

    private constructor(descriptor: CacheDescriptor<T>) {
        this.#descriptor = descriptor;

        globalThis.animeConCacheStorage ??= new Map();

        let store = globalThis.animeConCacheStorage.get(descriptor.name);
        if (!store) {
            store = {
                entries: new Map(),
                inFlight: new Map(),
            };
            globalThis.animeConCacheStorage.set(descriptor.name, store);
        }

        this.#entries = store.entries;
        this.#inFlight = store.inFlight;
    }

    /**
     * Returns the descriptor that describes the purpose of this cache.
     */
    get descriptor() { return this.#descriptor; }

    /**
     * Removes all elements from this cache.
     */
    clear() {
        for (const pending of this.#inFlight.values())
            pending.invalidated = true;

        this.#inFlight.clear();
        this.#entries.clear();
    }

    /**
     * Removes all elements from this cache that match the |params|.
     */
    delete(...args: CacheDeleteArgs<T>): void;
    delete(params?: any) {
        if (typeof params !== 'object' || params === null) {
            const key = serializeParams(params);
            if (this.#entries.get(key)?.params === params)
                this.#entries.delete(key);

            const pending = this.#inFlight.get(key);
            if (pending && pending.params === params) {
                pending.invalidated = true;
                this.#inFlight.delete(key);
            }

            return;
        }

        for (const [ key, entry ] of this.#entries) {
            if (matchesDeleteParams(entry.params, params))
                this.#entries.delete(key);
        }

        for (const [ key, pending ] of this.#inFlight) {
            if (matchesDeleteParams(pending.params, params)) {
                pending.invalidated = true;
                this.#inFlight.delete(key);
            }
        }
    }

    /**
     * Returns an iterator object that contains the [ params, contents ] pairs for all entries.
     */
    *entries(): IterableIterator<[ CacheParameters<T>, CacheContents<T> | null ]> {
        this.pruneExpiredEntries();
        for (const { params, contents } of this.#entries.values())
            yield [ params, contents ];
    }

    /**
     * Returns an iterator that, for each entry in the cache, returns the metadata.
     */
    *metadata(): IterableIterator<CacheEntryMetadata> {
        this.pruneExpiredEntries();
        for (const entry of this.#entries.values()) {
            yield {
                accessCount: entry.accessCount,
                bytes: this.getEntryBytes(entry),
                lastAccessTime: entry.lastAccessTime,
            };
        }
    }

    /**
     * Returns the metadata corresponding to the given |params|. Defaults to `undefined`.
     */
    getMetadata(...args: CacheAccessArgs<T>): CacheEntryMetadata | undefined;
    getMetadata(params?: any): CacheEntryMetadata | undefined {
        const entry = this.getValidEntry(serializeParams(params));
        if (!entry)
            return undefined;

        return {
            accessCount: entry.accessCount,
            bytes: this.getEntryBytes(entry),
            lastAccessTime: entry.lastAccessTime,
        };
    }

    /**
     * Returns the value corresponding to the given |params|. Defaults to `undefined`.
     */
    get<Result = CacheContents<T>>(...args: CacheAccessArgs<T>): Result | null | undefined;
    get(params?: any): any {
        const key = serializeParams(params);
        const entry = this.getValidEntry(key);

        if (entry)
            this.touchEntry(key, entry);

        return entry?.contents;
    }

    /**
     * Returns the value corresponding to the given |params|, or populates the cache with the given
     * |populateFn|. Concurrent misses for the same key coalesce into a single `populateFn` call.
     */
    getOrInsert<Result = CacheContents<T>>(...args: CacheGetOrInsertArgs<T>): Promise<Result | null>;
    getOrInsert(paramsOrPopulateFn: any, maybePopulateFn?: any, maybeSkipCache?: boolean)
        : Promise<any>
    {
        let params: any;
        let populateFn: any;
        let skipCache: boolean | undefined;

        if (typeof maybePopulateFn === 'function') {
            params = paramsOrPopulateFn;
            populateFn = maybePopulateFn;
            skipCache = maybeSkipCache;
        } else {
            params = undefined;
            populateFn = paramsOrPopulateFn;
            skipCache = maybePopulateFn;
        }

        if (skipCache) {
            return (async () => {
                const contents = await populateFn(params);
                this.set(...[ params, contents ] as CacheSetArgs<T>);
                return contents;
            })();
        }

        const key = serializeParams(params);
        const entry = this.getValidEntry(key);
        if (entry) {
            this.touchEntry(key, entry);
            return Promise.resolve(entry.contents);
        }

        const existing = this.#inFlight.get(key);
        if (existing)
            return existing.promise;

        const record: InFlightEntry<T> = {
            invalidated: false,
            params,
            promise: undefined as unknown as Promise<CacheContents<T> | null>,
        };

        record.promise = (async () => {
            try {
                const contents = await populateFn(params);
                if (!record.invalidated)
                    this.set(...[ params, contents ] as CacheSetArgs<T>);

                return contents;
            } finally {
                if (this.#inFlight.get(key) === record)
                    this.#inFlight.delete(key);
            }
        })();

        this.#inFlight.set(key, record);
        return record.promise;
    }

    /**
     * Returns whether the cache has a value corresponding to the given |params|.
     */
    has(...args: CacheAccessArgs<T>): boolean;
    has(params?: any): boolean {
        return this.getValidEntry(serializeParams(params)) !== undefined;
    }

    /**
     * Returns the parameters for all entries in the cache.
     */
    *params(): IterableIterator<CacheParameters<T>> {
        this.pruneExpiredEntries();
        for (const { params } of this.#entries.values())
            yield params;
    }

    /**
     * Sets the value corresponding to the given |params| to |contents|.
     */
    set(...args: CacheSetArgs<T>): void;
    set(paramsOrContents: any, maybeContents?: any) {
        this.pruneExpiredEntries();

        const params = maybeContents === undefined ? undefined : paramsOrContents;
        const contents = maybeContents === undefined ? paramsOrContents : maybeContents;

        const key = serializeParams(params);
        const pending = this.#inFlight.get(key);
        if (pending) {
            pending.invalidated = true;
            this.#inFlight.delete(key);
        }

        const descriptor = this.#descriptor;

        this.#entries.delete(key);

        this.#entries.set(key, {
            params, contents,

            expiresAt: descriptor.type === 'ttl'
                ? performance.now() + descriptor.ttl * 1000
                : null,

            accessCount: 1,
            bytes: undefined,
            lastAccessTime: performance.now(),
        });

        const maxSize = descriptor.type === 'lru' || descriptor.type === 'ttl'
            ? descriptor.maxSize
            : undefined;

        if (maxSize !== undefined) {
            while (this.#entries.size > maxSize) {
                const firstKey = this.#entries.keys().next().value;
                if (firstKey !== undefined)
                    this.#entries.delete(firstKey);
            }
        }
    }

    /**
     * Returns the values for all entries in the cache.
     */
    *values(): IterableIterator<CacheContents<T> | null> {
        this.pruneExpiredEntries();
        for (const { contents } of this.#entries.values())
            yield contents;
    }

    /**
     * Returns an iterator object that contains the [ params, contents ] pairs for all entries.
     */
    [Symbol.iterator]() { return this.entries(); }

    // ---------------------------------------------------------------------------------------------

    /**
     * Returns the byte size of `entry`, computing and caching it lazily on first request.
     */
    private getEntryBytes(entry: CacheEntry<T>): number {
        entry.bytes ??= calculateByteSize(entry.contents);
        return entry.bytes;
    }

    /**
     * Returns the entry for `key` if present and unexpired, lazily removing it if expired.
     */
    private getValidEntry(key: string): CacheEntry<T> | undefined {
        const entry = this.#entries.get(key);
        if (!entry)
            return undefined;

        if (entry.expiresAt !== null && performance.now() >= entry.expiresAt) {
            this.#entries.delete(key);
            return undefined;
        }

        return entry;
    }

    /**
     * Prunes all expired elements from this cache.
     */
    private pruneExpiredEntries() {
        if (this.#descriptor.type !== 'ttl')
            return;

        const now = performance.now();

        for (const [ key, entry ] of this.#entries) {
            if (entry.expiresAt !== null && now >= entry.expiresAt)
                this.#entries.delete(key);
        }
    }

    /**
     * Updates entry access count, last access time, and LRU recency.
     */
    private touchEntry(key: string, entry: CacheEntry<T>) {
        entry.accessCount++;
        entry.lastAccessTime = performance.now();

        const hasMaxSize = this.#descriptor.type === 'lru' ||
            (this.#descriptor.type === 'ttl' && this.#descriptor.maxSize !== undefined);

        if (hasMaxSize) {
            this.#entries.delete(key);
            this.#entries.set(key, entry);
        }
    }
}
