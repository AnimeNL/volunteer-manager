// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

const kCacheName = 'schedule-offline-v1';
const kLatestKey = '/__offline-schedule-latest';
const kSchedulePathRegex = /^\/schedule2\/([^/]+)(?:\/|$)/;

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

    if (data.type === 'CLEAR_OFFLINE_SCHEDULE') {
        event.waitUntil(caches.delete(kCacheName));
        return;
    }

    if (data.type === 'REFRESH_OFFLINE_SCHEDULE' && typeof data.eventSlug === 'string') {
        const slug = encodeURIComponent(data.eventSlug);
        const snapshotUrl = `/schedule2/${slug}/offline`;
        event.waitUntil(refreshSnapshot(snapshotUrl));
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

    event.respondWith(
        fetch(event.request).catch(async () => {
            const cache = await caches.open(kCacheName);

            if (scheduleMatch) {
                const eventSnapshot = await cache.match(`/schedule2/${scheduleMatch[1]}/offline`);
                if (eventSnapshot)
                    return eventSnapshot;
            }

            const latestSnapshot = await cache.match(kLatestKey);
            return latestSnapshot ?? Response.error();
        }),
    );
});

async function refreshSnapshot(snapshotUrl) {
    try {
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

        const cache = await caches.open(kCacheName);
        await Promise.all([
            cache.put(snapshotUrl, response.clone()),
            cache.put(kLatestKey, response),
        ]);
    } catch {
        // Offline or transient network error; retain the existing cached snapshot.
    }
}
