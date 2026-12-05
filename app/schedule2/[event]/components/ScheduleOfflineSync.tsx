// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect, useRef } from 'react';

/**
 * Cache Storage name shared with `public/sw.js` for the volunteer's offline schedule snapshot.
 */
const kOfflineScheduleCacheName = 'schedule-offline-v1';

/**
 * Minimum interval between background snapshot refreshes while the volunteer uses the portal.
 */
const kMinRefreshIntervalMs = 5 * 60 * 1000;

/**
 * Removes any locally cached offline schedule snapshots (for example, when signing out).
 */
export async function clearOfflineScheduleCache(): Promise<void> {
    try {
        if (typeof caches !== 'undefined')
            await caches.delete(kOfflineScheduleCacheName);
    } catch {
        // Ignore storage errors in restricted browsing contexts.
    }
}

/**
 * Props accepted by `<ScheduleOfflineSync>`.
 */
interface ScheduleOfflineSyncProps {
    eventSlug: string;
}

/**
 * Renderless client leaf mounted only for signed-in volunteers. Registers the root service worker
 * (`public/sw.js`) and keeps the volunteer's pure-HTML offline schedule snapshot up to date in
 * Cache Storage for both browser visits and installed PWAs.
 */
export function ScheduleOfflineSync(props: ScheduleOfflineSyncProps) {
    const { eventSlug } = props;
    const lastRefreshAtRef = useRef<number>(0);

    useEffect(() => {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator))
            return;

        let cancelled = false;

        async function refreshSnapshot(force: boolean) {
            if (cancelled || navigator.onLine === false)
                return;

            const now = Date.now();
            if (!force && now - lastRefreshAtRef.current < kMinRefreshIntervalMs)
                return;

            lastRefreshAtRef.current = now;

            try {
                const registration = await navigator.serviceWorker.ready;
                registration.active?.postMessage({
                    eventSlug,
                    type: 'REFRESH_OFFLINE_SCHEDULE',
                });
            } catch {
                // Ignore service worker messaging failures when unavailable.
            }
        }

        async function initialise() {
            try {
                await navigator.serviceWorker.register('/sw.js', {
                    scope: '/',
                    updateViaCache: 'none',
                });
                await refreshSnapshot(/* force= */ true);
            } catch {
                // Service workers may be disabled (e.g. private browsing); degrade silently.
            }
        }

        const handleVisible = () => {
            if (document.visibilityState === 'visible')
                void refreshSnapshot(/* force= */ false);
        };

        const handleOnline = () => {
            void refreshSnapshot(/* force= */ true);
        };

        void initialise();

        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisible);

        return () => {
            cancelled = true;
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisible);
        };
    }, [ eventSlug ]);

    return null;
}
