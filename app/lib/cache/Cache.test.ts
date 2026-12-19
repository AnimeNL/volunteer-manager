// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Cache } from './Cache';
import { kCacheDescriptor } from './CacheDescriptors';

describe('Cache', () => {
    beforeEach(() => {
        // Clear all entries from the shared storage before each test
        const cache = Cache.getInstance('ManifestLatestEvent');
        cache.clear();
        const adminCache = Cache.getInstance('AdminNavigationActiveEvents');
        adminCache.clear();
        const menuCache = Cache.getInstance('AdminNavigationMenuCache');
        menuCache.clear();

        // Clear any dynamic test caches if registered
        if (Object.hasOwn(kCacheDescriptor, 'TestCacheWithTTL')) {
            const ttlCache = Cache.getInstance('TestCacheWithTTL');
            ttlCache.clear();
        }
        if (Object.hasOwn(kCacheDescriptor, 'TestCacheWithParams')) {
            const paramsCache = Cache.getInstance('TestCacheWithParams');
            paramsCache.clear();
        }
        if (Object.hasOwn(kCacheDescriptor, 'TestCacheWithLRU')) {
            const lruCache = Cache.getInstance('TestCacheWithLRU');
            lruCache.clear();
        }
    });

    it('should throw for unknown cache types', () => {
        expect(() => Cache.getInstance('InvalidType' as any))
            .toThrow('Unknown cache type given: InvalidType');
    });

    it('should share underlying storage between instances of the same cache type', () => {
        const cache1 = Cache.getInstance('ManifestLatestEvent');
        const cache2 = Cache.getInstance('ManifestLatestEvent');
        const cache3 = Cache.getInstance('AdminNavigationActiveEvents');

        // Set on cache1, should be visible on cache2 but not cache3
        const manifestData = { name: 'AnimeCon 2026', fullName: 'AnimeCon 2026 Event' };
        cache1.set(manifestData);

        expect(cache2.has()).toBeTruthy();
        expect(cache2.get()).toEqual(manifestData);

        expect(cache3.has()).toBeFalsy();
    });

    it('should support basic get, set, has, and clear operations', () => {
        const cache = Cache.getInstance('TestCacheWithParams');

        const params1 = { a: 1, b: 'one' };
        const data1 = 'Event 1';

        const params2 = { a: 2, b: 'two' };
        const data2 = 'Event 2';

        expect(cache.has(params1)).toBeFalsy();
        expect(cache.get(params1)).toBeUndefined();

        cache.set(params1, data1);
        expect(cache.has(params1)).toBeTruthy();
        expect(cache.get(params1)).toEqual(data1);

        cache.set(params2, data2);
        expect(cache.has(params2)).toBeTruthy();
        expect(cache.get(params2)).toEqual(data2);

        cache.clear();
        expect(cache.has(params1)).toBeFalsy();
        expect(cache.has(params2)).toBeFalsy();
    });

    it('should handle getOrInsert with population functions, including null values', async () => {
        const cache = Cache.getInstance('TestCacheWithParams');
        const params = { a: 1, b: 'one' };
        const data = 'Event 1';

        let callCount = 0;
        const populateFn = async () => {
            callCount++;
            return data;
        };

        // First call: should run the populate function and cache the result
        const result1 = await cache.getOrInsert(params, populateFn);
        expect(result1).toEqual(data);
        expect(callCount).toEqual(1);

        // Second call: should retrieve from cache without running the populate function
        const result2 = await cache.getOrInsert(params, populateFn);
        expect(result2).toEqual(data);
        expect(callCount).toEqual(1);

        // Clear and test populating with null
        cache.clear();
        let nullCallCount = 0;
        const populateNullFn = async () => {
            nullCallCount++;
            return null;
        };

        const resultNull1 = await cache.getOrInsert(params, populateNullFn);
        expect(resultNull1).toBeNull();
        expect(nullCallCount).toEqual(1);

        const resultNull2 = await cache.getOrInsert(params, populateNullFn);
        expect(resultNull2).toBeNull();
        expect(nullCallCount).toEqual(1);
    });

    it('should respect the skipCache parameter', async () => {
        // Scenario 1: Cache with parameters (TestCacheWithParams)
        {
            const cache = Cache.getInstance('TestCacheWithParams');
            cache.clear();

            const params = { a: 42, b: 'hello' };
            let callCount = 0;
            const populateFn = async () => {
                callCount++;
                return `value-${callCount}`;
            };

            // First call: should run populateFn and cache result
            const result1 = await cache.getOrInsert(params, populateFn, /* skipCache= */ false);
            expect(result1).toEqual('value-1');
            expect(callCount).toEqual(1);

            // Second call with skipCache = false: should hit cache
            const result2 = await cache.getOrInsert(params, populateFn, /* skipCache= */ false);
            expect(result2).toEqual('value-1');
            expect(callCount).toEqual(1);

            // Third call with skipCache = true: should bypass cache lookup, run populateFn, and store/return new value
            const result3 = await cache.getOrInsert(params, populateFn, /* skipCache= */ true);
            expect(result3).toEqual('value-2');
            expect(callCount).toEqual(2);

            // Fourth call with skipCache = false: should hit cache with the updated value
            const result4 = await cache.getOrInsert(params, populateFn, /* skipCache= */ false);
            expect(result4).toEqual('value-2');
            expect(callCount).toEqual(2);
        }

        // Scenario 2: Cache without parameters (AdminNavigationActiveEvents)
        {
            const cache = Cache.getInstance('AdminNavigationActiveEvents');
            cache.clear();

            let callCount = 0;
            const populateFn = async () => {
                callCount++;
                return [ { concluded: false, label: `Event ${callCount}`, slug: `event-${callCount}` } ];
            };

            // First call: should run populateFn and cache result
            const result1 = await cache.getOrInsert(populateFn, /* skipCache= */ false);
            expect(result1?.[0].slug).toEqual('event-1');
            expect(callCount).toEqual(1);

            // Second call with skipCache = false: should hit cache
            const result2 = await cache.getOrInsert(populateFn, /* skipCache= */ false);
            expect(result2?.[0].slug).toEqual('event-1');
            expect(callCount).toEqual(1);

            // Third call with skipCache = true: should bypass cache, run populateFn, and store/return new value
            const result3 = await cache.getOrInsert(populateFn, /* skipCache= */ true);
            expect(result3?.[0].slug).toEqual('event-2');
            expect(callCount).toEqual(2);

            // Fourth call with skipCache = false: should hit cache with the updated value
            const result4 = await cache.getOrInsert(populateFn, /* skipCache= */ false);
            expect(result4?.[0].slug).toEqual('event-2');
            expect(callCount).toEqual(2);
        }
    });

    it('should support deleting entries by partial parameter matches', () => {
        const cache = Cache.getInstance('TestCacheWithParams');

        const entry1 = { a: 1, b: 'foo' };
        const entry2 = { a: 1, b: 'bar' };
        const entry3 = { a: 2, b: 'foo' };

        cache.set(entry1, 'data1');
        cache.set(entry2, 'data2');
        cache.set(entry3, 'data3');

        // Delete with partial match { a: 1 } should delete entry1 and entry2 but keep entry3
        cache.delete({ a: 1 });
        expect(cache.has(entry1)).toBeFalsy();
        expect(cache.has(entry2)).toBeFalsy();
        expect(cache.has(entry3)).toBeTruthy();

        // Delete with partial match { b: 'foo' } should delete entry3
        cache.delete({ b: 'foo' });
        expect(cache.has(entry3)).toBeFalsy();
    });

    it('should support iterating over entries, values, and params', () => {
        const cache = Cache.getInstance('TestCacheWithParams');

        const params1 = { a: 1, b: 'one' };
        const data1 = 'Event 1';

        const params2 = { a: 2, b: 'two' };
        const data2 = 'Event 2';

        cache.set(params1, data1);
        cache.set(params2, data2);

        // Check entries iterator
        const entries = Array.from(cache);
        expect(entries).toHaveLength(2);
        expect(entries).toContainEqual([ params1, data1 ]);
        expect(entries).toContainEqual([ params2, data2 ]);

        // Check entries() iterator explicitly
        const entriesIter = Array.from({ [Symbol.iterator]: () => cache.entries() });
        expect(entriesIter).toEqual(entries);

        // Check params iterator
        const params = Array.from({ [Symbol.iterator]: () => cache.params() });
        expect(params).toHaveLength(2);
        expect(params).toContainEqual(params1);
        expect(params).toContainEqual(params2);

        // Check values iterator
        const values = Array.from({ [Symbol.iterator]: () => cache.values() });
        expect(values).toHaveLength(2);
        expect(values).toContainEqual(data1);
        expect(values).toContainEqual(data2);
    });

    describe('TTL and expiration behaviour', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should respect TTL expiration times and prune automatically', () => {
            const cache = Cache.getInstance('TestCacheWithTTL');
            const params = { key: 'foo' };
            const data = 'some-value';

            cache.set(params, data);
            expect(cache.has(params)).toBeTruthy();
            expect(cache.get(params)).toEqual(data);

            // Advance timers by 5 seconds (not yet expired)
            vi.advanceTimersByTime(5000);
            expect(cache.has(params)).toBeTruthy();
            expect(cache.get(params)).toEqual(data);

            // Advance timers by another 5 seconds (total 10 seconds, should be expired)
            vi.advanceTimersByTime(5000);
            expect(cache.has(params)).toBeFalsy();
            expect(cache.get(params)).toBeUndefined();
        });

        it('should filter out expired items in iterators', () => {
            const cache = Cache.getInstance('TestCacheWithTTL');
            cache.set({ key: 'v1' }, 'data1');

            vi.advanceTimersByTime(5000);
            cache.set({ key: 'v2' }, 'data2');

            // Both should be in iterator
            let entries = Array.from(cache);
            expect(entries).toHaveLength(2);

            // Advance by another 6 seconds. v1 is at 11s (expired), v2 is at 6s (active).
            vi.advanceTimersByTime(6000);

            entries = Array.from(cache);
            expect(entries).toHaveLength(1);
            expect(entries[0][1]).toBe('data2');
        });

        it('should enforce LRU maxSize alongside TTL when configured', () => {
            const cache = Cache.getInstance('TestCacheWithBoundedTTL');
            cache.clear();

            cache.set({ key: '1' }, 'data1');
            cache.set({ key: '2' }, 'data2');

            // Touch '1' so '2' becomes the least recently used entry:
            expect(cache.get({ key: '1' })).toBe('data1');

            cache.set({ key: '3' }, 'data3');
            expect(cache.has({ key: '1' })).toBeTruthy();
            expect(cache.has({ key: '2' })).toBeFalsy();
            expect(cache.has({ key: '3' })).toBeTruthy();

            // Remaining entries still expire once the TTL elapses:
            vi.advanceTimersByTime(10_000);
            expect(cache.has({ key: '1' })).toBeFalsy();
            expect(cache.has({ key: '3' })).toBeFalsy();
        });

        it('should check expiry lazily on single-key reads without full scans', async () => {
            const cache = Cache.getInstance('TestCacheWithTTL');
            cache.set({ key: 'a' }, 'alpha');
            cache.set({ key: 'b' }, 'beta');

            const iteratorSpy = vi.spyOn(Map.prototype, Symbol.iterator);
            try {
                expect(cache.has({ key: 'a' })).toBeTruthy();
                expect(cache.get({ key: 'a' })).toBe('alpha');
                expect(cache.getMetadata({ key: 'a' })).toBeDefined();
                expect(await cache.getOrInsert({ key: 'a' }, async () => 'new')).toBe('alpha');
                expect(iteratorSpy).not.toHaveBeenCalled();

                vi.advanceTimersByTime(10_000);

                expect(cache.has({ key: 'a' })).toBeFalsy();
                expect(cache.get({ key: 'b' })).toBeUndefined();
                expect(cache.getMetadata({ key: 'a' })).toBeUndefined();
                expect(iteratorSpy).not.toHaveBeenCalled();
            } finally {
                iteratorSpy.mockRestore();
            }
        });

        it('should prune expired entries on set before LRU eviction', () => {
            const cache = Cache.getInstance('TestCacheWithBoundedTTL');
            cache.clear();

            cache.set({ key: '1' }, 'data1');
            vi.advanceTimersByTime(6_000);
            cache.set({ key: '2' }, 'data2');

            // Advance 5s: '1' is at 11s (expired), '2' is at 5s (still valid).
            vi.advanceTimersByTime(5_000);
            cache.set({ key: '3' }, 'data3');

            expect(cache.has({ key: '1' })).toBeFalsy();
            expect(cache.has({ key: '2' })).toBeTruthy();
            expect(cache.has({ key: '3' })).toBeTruthy();
        });
    });

    describe('metadata()', () => {
        it('should track access count, last access time, and byte size', () => {
            const cache = Cache.getInstance('TestCacheWithParams');

            const params1 = { a: 1, b: 'foo' };
            const data1 = 'hello'; // 5 bytes in UTF-8
            const params2 = { a: 2, b: 'bar' };
            const data2 = 'world!'; // 6 bytes in UTF-8

            // Initially empty
            expect(Array.from(cache.metadata())).toHaveLength(0);

            // Add entries
            const beforeSet = performance.now();
            cache.set(params1, data1);
            cache.set(params2, data2);

            let metadata = Array.from(cache.metadata());
            expect(metadata).toHaveLength(2);

            // Sort metadata by byte size or find the specific ones
            const meta1 = metadata.find(m => m.bytes === 5)!;
            const meta2 = metadata.find(m => m.bytes === 6)!;

            expect(meta1).toBeDefined();
            expect(meta1.accessCount).toBe(1); // Set counts as initial access
            expect(meta1.lastAccessTime).toBeGreaterThanOrEqual(beforeSet);

            expect(meta2).toBeDefined();
            expect(meta2.accessCount).toBe(1);
            expect(meta2.lastAccessTime).toBeGreaterThanOrEqual(beforeSet);

            // Get data1 (cache hit, accessCount increments)
            const beforeGet = performance.now();
            cache.get(params1);

            metadata = Array.from(cache.metadata());
            const meta1Updated = metadata.find(m => m.bytes === 5)!;
            expect(meta1Updated.accessCount).toBe(2);
            expect(meta1Updated.lastAccessTime).toBeGreaterThanOrEqual(beforeGet);

            // Check getOrInsert hit
            const beforeGetOrInsert = performance.now();
            cache.getOrInsert(params2, async () => 'ignored');

            metadata = Array.from(cache.metadata());
            const meta2Updated = metadata.find(m => m.bytes === 6)!;
            expect(meta2Updated.accessCount).toBe(2);
            expect(meta2Updated.lastAccessTime).toBeGreaterThanOrEqual(beforeGetOrInsert);
        });

        it('should handle null and object contents correctly for byte size', async () => {
            const cache = Cache.getInstance('AdminNavigationActiveEvents');
            const data = [ { concluded: false, label: 'Event 1', slug: 'event-1' } ];

            await cache.getOrInsert(async () => data);
            let metadata = Array.from(cache.metadata());
            expect(metadata).toHaveLength(1);
            expect(metadata[0].bytes).toBe(new TextEncoder().encode(JSON.stringify(data)).length);

            // Set to null
            cache.set(null as any);
            metadata = Array.from(cache.metadata());
            expect(metadata).toHaveLength(1);
            expect(metadata[0].bytes).toBe(0);
        });

        it('should compute and cache byte sizes lazily when metadata is requested', () => {
            const cache = Cache.getInstance('ManifestLatestEvent');
            const data = { name: 'AnimeCon 2026', fullName: 'AnimeCon 2026 Event' };
            const expectedBytes = new TextEncoder().encode(JSON.stringify(data)).length;

            const stringifySpy = vi.spyOn(JSON, 'stringify');
            try {
                cache.set(data);
                expect(stringifySpy).not.toHaveBeenCalled();

                const meta1 = cache.getMetadata();
                expect(meta1?.bytes).toBe(expectedBytes);
                expect(stringifySpy).toHaveBeenCalledTimes(1);

                const meta2 = cache.getMetadata();
                expect(meta2?.bytes).toBe(expectedBytes);
                expect(Array.from(cache.metadata())[0].bytes).toBe(expectedBytes);
                expect(stringifySpy).toHaveBeenCalledTimes(1);
            } finally {
                stringifySpy.mockRestore();
            }
        });
    });

    describe('LRU eviction behaviour', () => {
        it('should respect max size and evict least recently used items on set', () => {
            const cache = Cache.getInstance('TestCacheWithLRU');

            cache.set({ key: '1' }, 'data1');
            cache.set({ key: '2' }, 'data2');
            cache.set({ key: '3' }, 'data3');

            expect(cache.has({ key: '1' })).toBeTruthy();
            expect(cache.has({ key: '2' })).toBeTruthy();
            expect(cache.has({ key: '3' })).toBeTruthy();

            // Set a 4th item, should evict '1' (least recently used)
            cache.set({ key: '4' }, 'data4');

            expect(cache.has({ key: '1' })).toBeFalsy();
            expect(cache.has({ key: '2' })).toBeTruthy();
            expect(cache.has({ key: '3' })).toBeTruthy();
            expect(cache.has({ key: '4' })).toBeTruthy();
        });

        it('should refresh recency on get', () => {
            const cache = Cache.getInstance('TestCacheWithLRU');

            cache.set({ key: '1' }, 'data1');
            cache.set({ key: '2' }, 'data2');
            cache.set({ key: '3' }, 'data3');

            // Access '1', making '2' the least recently used
            expect(cache.get({ key: '1' })).toBe('data1');

            // Set a 4th item, should evict '2'
            cache.set({ key: '4' }, 'data4');

            expect(cache.has({ key: '1' })).toBeTruthy();
            expect(cache.has({ key: '2' })).toBeFalsy();
            expect(cache.has({ key: '3' })).toBeTruthy();
            expect(cache.has({ key: '4' })).toBeTruthy();
        });

        it('should refresh recency on getOrInsert', async () => {
            const cache = Cache.getInstance('TestCacheWithLRU');

            cache.set({ key: '1' }, 'data1');
            cache.set({ key: '2' }, 'data2');
            cache.set({ key: '3' }, 'data3');

            // Access '1' via getOrInsert, making '2' the least recently used
            await cache.getOrInsert({ key: '1' }, async () => 'ignored');

            // Set a 4th item, should evict '2'
            cache.set({ key: '4' }, 'data4');

            expect(cache.has({ key: '1' })).toBeTruthy();
            expect(cache.has({ key: '2' })).toBeFalsy();
            expect(cache.has({ key: '3' })).toBeTruthy();
            expect(cache.has({ key: '4' })).toBeTruthy();
        });

        it('should refresh recency on set of existing key', () => {
            const cache = Cache.getInstance('TestCacheWithLRU');

            cache.set({ key: '1' }, 'data1');
            cache.set({ key: '2' }, 'data2');
            cache.set({ key: '3' }, 'data3');

            // Update '1' via set, making '2' the least recently used
            cache.set({ key: '1' }, 'data1-updated');

            // Set a 4th item, should evict '2'
            cache.set({ key: '4' }, 'data4');

            expect(cache.get({ key: '1' })).toBe('data1-updated');
            expect(cache.has({ key: '2' })).toBeFalsy();
            expect(cache.has({ key: '3' })).toBeTruthy();
            expect(cache.has({ key: '4' })).toBeTruthy();
        });
    });

    describe('in-flight coalescing', () => {
        it('should coalesce concurrent misses across Cache.getInstance handles', async () => {
            const cacheA = Cache.getInstance('TestCacheWithParams');
            const cacheB = Cache.getInstance('TestCacheWithParams');
            const params = { a: 7, b: 'coalesce' };

            let calls = 0;
            let resolveFn!: (value: string) => void;
            const populateFn = () => {
                calls++;
                return new Promise<string>(resolve => {
                    resolveFn = resolve;
                });
            };

            const first = cacheA.getOrInsert(params, populateFn);
            const second = cacheB.getOrInsert(params, populateFn);
            expect(calls).toBe(1);

            resolveFn('shared-result');
            expect(await Promise.all([ first, second ])).toEqual([
                'shared-result',
                'shared-result',
            ]);
            expect(cacheA.get(params)).toBe('shared-result');
        });

        it('should propagate rejections and allow retries', async () => {
            const cacheA = Cache.getInstance('TestCacheWithParams');
            const cacheB = Cache.getInstance('TestCacheWithParams');
            const params = { a: 8, b: 'reject' };

            let rejectFn!: (reason: Error) => void;
            const first = cacheA.getOrInsert(params, () => new Promise<string>((_, reject) => {
                rejectFn = reject;
            }));
            const second = cacheB.getOrInsert(params, async () => 'unexpected');

            rejectFn(new Error('boom'));
            await expect(first).rejects.toThrow('boom');
            await expect(second).rejects.toThrow('boom');
            expect(cacheA.has(params)).toBe(false);

            const retry = await cacheA.getOrInsert(params, async () => 'recovered');
            expect(retry).toBe('recovered');
        });

        it('should discard stale writes if clear() or delete() runs while in flight', async () => {
            const cacheA = Cache.getInstance('TestCacheWithParams');
            const cacheB = Cache.getInstance('TestCacheWithParams');
            const params = { a: 9, b: 'stale' };

            let resolveFirst!: (value: string) => void;
            const first = cacheA.getOrInsert(params, () => new Promise<string>(resolve => {
                resolveFirst = resolve;
            }));

            cacheB.delete({ a: 9 });
            const second = await cacheB.getOrInsert(params, async () => 'fresh');
            expect(second).toBe('fresh');

            resolveFirst('stale');
            expect(await first).toBe('stale');
            expect(cacheA.get(params)).toBe('fresh');

            let resolveCleared!: (value: string) => void;
            const thirdParams = { a: 10, b: 'cleared' };
            const third = cacheA.getOrInsert(thirdParams, () => new Promise<string>(resolve => {
                resolveCleared = resolve;
            }));
            cacheB.clear();
            resolveCleared('stale-cleared');
            expect(await third).toBe('stale-cleared');
            expect(cacheA.has(thirdParams)).toBe(false);
        });
    });

    describe('getAll()', () => {
        it('should return all non-internal cache instances', () => {
            const caches = Cache.getAll();

            expect(caches.length).greaterThanOrEqual(1);

            const names = caches.map(c => c.descriptor.name);
            expect(names).toContain('ManifestLatestEvent');
            expect(names).toContain('AdminNavigationActiveEvents');
            expect(names).toContain('AdminNavigationMenuCache');

            // Should not contain internal test caches
            expect(names).not.toContain('TestCacheWithParams');
            expect(names).not.toContain('TestCacheWithLRU');
            expect(names).not.toContain('TestCacheWithTTL');

            // Each item should be a Cache instance
            for (const cache of caches) {
                expect(cache).toBeInstanceOf(Cache);
            }
        });
    });
});

