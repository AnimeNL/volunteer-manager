// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { after } from 'next/server';

import { Cache } from '@lib/cache';
import { writeUserSetting } from '@lib/UserSettings';
import db, { tUsersSettings } from '@lib/database';

/**
 * User setting key storing the epoch millisecond timestamp when a volunteer last opened the
 * schedule portal.
 */
const kLastSeenSettingKey = 'user-schedule-last-seen-ms' as const;

/**
 * Minimum interval between persisted last-seen writes for a single volunteer (15 minutes).
 */
const kRecordThrottleMs = 15 * 60 * 1000;

/**
 * Returns the process-wide cached map of `userId -> lastSeenScheduleMs`, lazily hydrating once
 * from `users_settings` on cold start so subsequent reads perform zero database queries.
 */
export async function getScheduleLastSeenMap(): Promise<Map<number, number>> {
    const cache = Cache.getInstance('ScheduleLastSeen');
    const cached = await cache.getOrInsert(async () => {
        const rows = await db.selectFrom(tUsersSettings)
            .where(tUsersSettings.settingName.equals(kLastSeenSettingKey))
            .select({
                userId: tUsersSettings.userId,
                value: tUsersSettings.settingValue,
            })
            .executeSelectMany();

        const map = new Map<number, number>();
        for (const row of rows) {
            const parsed = Number(row.value);
            if (Number.isFinite(parsed) && parsed > 0)
                map.set(row.userId, parsed);
        }

        return map;
    });

    return cached ?? new Map();
}

/**
 * Records that `userId` opened the schedule portal at `nowMs`. Updates the in-memory cache
 * immediately and persists to `users_settings` asynchronously via `after()`, throttled to at most
 * once per `kRecordThrottleMs` per volunteer.
 */
export function recordScheduleSeen(userId: number, nowMs: number): void {
    const cache = Cache.getInstance('ScheduleLastSeen');
    const existing = cache.get();

    if (existing) {
        const previous = existing.get(userId);
        if (previous !== undefined && nowMs - previous < kRecordThrottleMs)
            return;

        existing.set(userId, nowMs);
        after(async () => {
            try {
                await writeUserSetting(userId, kLastSeenSettingKey, nowMs);
            } catch (error) {
                console.error('Unable to persist schedule last-seen timestamp:', error);
            }
        });
        return;
    }

    after(async () => {
        try {
            const map = await getScheduleLastSeenMap();
            const previous = map.get(userId);
            if (previous !== undefined && nowMs - previous < kRecordThrottleMs)
                return;

            map.set(userId, nowMs);
            await writeUserSetting(userId, kLastSeenSettingKey, nowMs);
        } catch (error) {
            console.error('Unable to persist schedule last-seen timestamp:', error);
        }
    });
}
