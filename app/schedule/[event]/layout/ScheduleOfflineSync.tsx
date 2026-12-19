// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useEffect } from 'react';

/**
 * Cache Storage name shared with `public/sw.js` for the volunteer's offline schedule snapshot.
 */
const kOfflineScheduleCacheName = 'schedule-offline-v1';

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

let swRegistrationPromise: Promise<ServiceWorkerRegistration> | undefined;

/**
 * Renderless client leaf mounted only for signed-in volunteers. Registers the root service worker
 * (`public/sw.js`) and requests background refreshes of the volunteer's pure-HTML offline schedule
 * snapshot (throttled inside the service worker across tabs and PWA launches).
 */
export function ScheduleOfflineSync(props: ScheduleOfflineSyncProps) {
    const { eventSlug } = props;

    useEffect(() => {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator))
            return;

        let cancelled = false;

        async function refreshSnapshot(force: boolean) {
            if (cancelled || navigator.onLine === false)
                return;

            try {
                const registration = await navigator.serviceWorker.ready;
                if (!cancelled && registration.active) {
                    registration.active.postMessage({
                        eventSlug,
                        force,
                        type: 'REFRESH_OFFLINE_SCHEDULE',
                    });
                }
            } catch {
                // Ignore service worker messaging failures when unavailable.
            }
        }

        async function initialise() {
            try {
                swRegistrationPromise ??= navigator.serviceWorker.register('/sw.js', {
                    scope: '/',
                    updateViaCache: 'none',
                }).catch(error => {
                    swRegistrationPromise = undefined;
                    throw error;
                });
                await swRegistrationPromise;
                await refreshSnapshot(/* force= */ false);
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
