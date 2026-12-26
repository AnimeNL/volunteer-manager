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
 * In-memory overrides for volunteers muted while a dry-run or time-offset session is active,
 * kept separate from `users_settings` and the real `ScheduleLastSeen` cache.
 */
const kDryRunLastSeen = new Map<number, number>();

/**
 * Returns the process-wide cached map of `userId -> lastSeenScheduleMs`, lazily hydrating once
 * from `users_settings` on cold start so subsequent reads perform zero database queries.
 */
export async function getScheduleLastSeenMap(
    options?: { dryRun?: boolean }): Promise<Map<number, number>>
{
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

    const baseMap = cached ?? new Map<number, number>();
    if (!options?.dryRun || kDryRunLastSeen.size === 0)
        return baseMap;

    const merged = new Map(baseMap);
    for (const [ userId, dryRunMs ] of kDryRunLastSeen)
        merged.set(userId, Math.max(merged.get(userId) ?? 0, dryRunMs));

    return merged;
}

function isStale(map: ReadonlyMap<number, number>, userId: number, nowMs: number): boolean {
    const previous = map.get(userId);
    return previous === undefined || nowMs - previous >= kRecordThrottleMs;
}

async function persistScheduleSeen(userId: number, nowMs: number): Promise<void> {
    try {
        await writeUserSetting(userId, kLastSeenSettingKey, nowMs);
    } catch (error) {
        console.error('Unable to persist schedule last-seen timestamp:', error);
    }
}

/**
 * Clears in-memory dry-run schedule last-seen overrides for `userId` (or all users when omitted)
 * so unseen-shift warnings re-evaluate cleanly after the dry-run or offset clock changes.
 */
export function resetDryRunScheduleLastSeen(userId?: number): void {
    if (userId !== undefined)
        kDryRunLastSeen.delete(userId);
    else
        kDryRunLastSeen.clear();
}

/**
 * Immediately marks `userId` as having seen their schedule at `nowMs`, bypassing the background
 * recording throttle. Updates the in-memory `ScheduleLastSeen` cache and awaits persistence to
 * `users_settings` so subsequent renders reflect the change immediately.
 */
export async function markScheduleSeen(
    userId: number, nowMs: number, options?: { dryRun?: boolean }): Promise<void>
{
    if (options?.dryRun) {
        kDryRunLastSeen.set(userId, nowMs);
        return;
    }

    const map = await getScheduleLastSeenMap();
    await writeUserSetting(userId, kLastSeenSettingKey, nowMs);
    map.set(userId, nowMs);
}

/**
 * Records that `userId` opened the schedule portal at `nowMs`. Updates the in-memory cache
 * immediately and persists to `users_settings` asynchronously via `after()`, throttled to at most
 * once per `kRecordThrottleMs` per volunteer.
 */
export function recordScheduleSeen(userId: number, nowMs: number): void {
    const existing = Cache.getInstance('ScheduleLastSeen').get();
    if (existing) {
        if (!isStale(existing, userId, nowMs))
            return;

        existing.set(userId, nowMs);
        after(() => persistScheduleSeen(userId, nowMs));
        return;
    }

    after(async () => {
        const map = await getScheduleLastSeenMap();
        if (!isStale(map, userId, nowMs))
            return;

        map.set(userId, nowMs);
        await persistScheduleSeen(userId, nowMs);
    });
}
