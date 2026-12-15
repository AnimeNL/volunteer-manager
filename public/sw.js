// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const kCacheName = 'schedule-offline-v1';
const kLatestKey = '/__offline-schedule-latest';
const kMinRefreshIntervalMs = 5 * 60 * 1000;
const kNavigationFetchTimeoutMs = 5000;
const kSchedulePathRegex = /^\/schedule\/([^/]+)(?:\/|$)/;

self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== kCacheName).map(key => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('message', event => {
    const data = event.data;
    if (!data || typeof data !== 'object')
        return;

    if (data.type === 'REFRESH_OFFLINE_SCHEDULE' && typeof data.eventSlug === 'string') {
        const slug = encodeURIComponent(data.eventSlug);
        const snapshotUrl = `/schedule/${slug}/offline`;
        event.waitUntil(refreshSnapshot(snapshotUrl, Boolean(data.force)));
    }
});

self.addEventListener('fetch', event => {
    if (event.request.mode !== 'navigate')
        return;

    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin)
        return;

    const scheduleMatch = kSchedulePathRegex.exec(url.pathname);
    const isRootLaunch = url.pathname === '/';

    if (!scheduleMatch && !isRootLaunch)
        return;

    event.respondWith((async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), kNavigationFetchTimeoutMs);
        try {
            const response = await fetch(event.request, { signal: controller.signal });
            if (response.status >= 500)
                return (await matchOfflineSnapshot(scheduleMatch?.[1])) ?? response;

            return response;
        } catch {
            const snapshot = await matchOfflineSnapshot(scheduleMatch?.[1]);
            return snapshot ?? Response.error();
        } finally {
            clearTimeout(timeoutId);
        }
    })());
});

async function matchOfflineSnapshot(eventSlug) {
    const cache = await caches.open(kCacheName);

    if (eventSlug) {
        const eventSnapshot = await cache.match(`/schedule/${eventSlug}/offline`);
        if (eventSnapshot)
            return eventSnapshot;
    }

    return cache.match(kLatestKey);
}

async function refreshSnapshot(snapshotUrl, force) {
    try {
        const cache = await caches.open(kCacheName);

        if (!force) {
            const existing = await cache.match(snapshotUrl);
            const savedAt = existing ? Date.parse(existing.headers.get('date') || '') : Number.NaN;
            if (Number.isFinite(savedAt) && Date.now() - savedAt < kMinRefreshIntervalMs)
                return;
        }

        const response = await fetch(snapshotUrl, {
            cache: 'no-store',
            credentials: 'same-origin',
        });

        if (response.status === 401 || response.status === 403) {
            await caches.delete(kCacheName);
            return;
        }

        if (!response.ok)
            return;

        await Promise.all([
            cache.put(snapshotUrl, response.clone()),
            cache.put(kLatestKey, response),
        ]);
    } catch {
        // Offline or transient network error; retain the existing cached snapshot.
    }
}
