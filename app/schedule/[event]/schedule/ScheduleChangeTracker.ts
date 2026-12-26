// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { after } from 'next/server';

import type { CachedEvent } from '@lib/cache';
import type { ScheduleMutation } from '@lib/database';
import { Cache } from '@lib/cache';
import { ScheduleChangeDiffer, type ScheduleChangeKind, loadScheduleChangeInputs }
    from '@lib/event';
import { formatDate } from '@lib/Temporal';
import { readUserSetting, writeUserSetting } from '@lib/UserSettings';

import { kScheduleMutation } from '@lib/database';

const kChangesSeenSettingKey = 'user-schedule-changes-seen-ms' as const;
const kLookbackDays = 30;
const kTrackedMutations = new Set<ScheduleMutation>([
    kScheduleMutation.Created,
    kScheduleMutation.Updated,
    kScheduleMutation.Deleted,
    kScheduleMutation.Swapped,
]);

// In-memory overrides for dry-run or time-offset sessions so testing never pollutes user settings.
const kDryRunChangesSeen = new Map<number, number>();

type ScheduleChangeInputs = Awaited<ReturnType<typeof loadScheduleChangeInputs>>;

interface ScheduleChangeHistoryEntry extends ScheduleChangeInputs {
    latestByUserId: Map<number, number>;
}

/** Serialisable summary of a single net shift change rendered in `<ScheduleChangesBanner>`. */
interface ScheduleChangeSummaryItem {
    kind: ScheduleChangeKind;
    previousShiftName?: string;
    previousTime?: string;
    scheduleId: number;
    shiftName: string;
    time: string;
}

/** Unacknowledged schedule changes returned to `/schedule/[event]/schedule`. */
export interface VolunteerScheduleChanges {
    changes: ScheduleChangeSummaryItem[];
    sinceLabel: string;
}

interface ScheduleChangeContext {
    currentTime: Temporal.ZonedDateTime;
    event: Pick<CachedEvent, 'id' | 'startTime' | 'timeZone'>;
    hasTimeOffset: boolean;
    user: { id: number };
}

function buildLatestMutationMap(logs: ScheduleChangeInputs['logs']): Map<number, number> {
    const latestByUserId = new Map<number, number>();
    for (const entry of logs) {
        if (!kTrackedMutations.has(entry.mutation))
            continue;

        const mutationMs = entry.mutationDate.epochMilliseconds;
        for (const affectedUserId of [ entry.beforeUserId, entry.afterUserId ]) {
            if (affectedUserId === undefined || affectedUserId === entry.mutationUserId)
                continue;

            const previous = latestByUserId.get(affectedUserId);
            if (previous === undefined || mutationMs > previous)
                latestByUserId.set(affectedUserId, mutationMs);
        }
    }

    return latestByUserId;
}

function formatShiftRange(
    start: Temporal.ZonedDateTime,
    end: Temporal.ZonedDateTime,
    timeZone: string): string
{
    const localStart = start.withTimeZone(timeZone);
    const localEnd = end.withTimeZone(timeZone);
    const sameDay = Temporal.PlainDate.compare(
        localStart.toPlainDate(), localEnd.toPlainDate()) === 0;

    const startText = formatDate(localStart, 'dddd HH:mm');
    const endText = formatDate(localEnd, sameDay ? 'HH:mm' : 'dddd HH:mm');
    return `${startText}–${endText}`;
}

async function persistInitialWatermark(userId: number, nowMs: number): Promise<void> {
    try {
        await writeUserSetting(userId, kChangesSeenSettingKey, nowMs);
    } catch (error) {
        console.error('Unable to initialise schedule-change watermark:', error);
    }
}

/**
 * Computes and acknowledges unseen personal shift changes on `/schedule/[event]/schedule`, backed
 * by the cached `ScheduleChangeHistory` entry and a dedicated per-user acknowledgement watermark.
 */
export class ScheduleChangeTracker {
    readonly #context: ScheduleChangeContext;

    constructor(context: ScheduleChangeContext) {
        this.#context = context;
    }

    /** Returns upcoming net shift changes since the volunteer's watermark, or `undefined`. */
    async getUnseenChanges(): Promise<VolunteerScheduleChanges | undefined> {
        const { currentTime, event, hasTimeOffset, user } = this.#context;
        const seenMs = hasTimeOffset
            ? kDryRunChangesSeen.get(user.id)
            : await readUserSetting(user.id, kChangesSeenSettingKey);

        if (seenMs === undefined) {
            if (!hasTimeOffset) {
                const nowMs = Temporal.Now.instant().epochMilliseconds;
                after(() => persistInitialWatermark(user.id, nowMs));
            }
            return undefined;
        }

        const history = await this.#loadHistory();
        const latestMs = history.latestByUserId.get(user.id);
        if (!latestMs || latestMs <= seenMs)
            return undefined;

        const watermark = Temporal.Instant.fromEpochMilliseconds(seenMs)
            .toZonedDateTimeISO(event.timeZone);
        const differ = new ScheduleChangeDiffer(event.startTime, event.timeZone);
        const rawChanges = differ.computeVolunteerChanges(
            user.id, watermark, history.logs, history.currentByScheduleId,
            { includeSwaps: true });

        const nowMs = currentTime.epochMilliseconds;
        const upcoming = rawChanges.filter(change => change.end.epochMilliseconds > nowMs);
        if (!upcoming.length)
            return undefined;

        return {
            changes: upcoming.map(change => ({
                kind: change.kind,
                previousShiftName: change.previousShiftName,
                previousTime: change.kind === 'moved' && change.previousStart && change.previousEnd
                    ? formatShiftRange(change.previousStart, change.previousEnd, event.timeZone)
                    : undefined,
                scheduleId: change.scheduleId,
                shiftName: change.shiftName,
                time: formatShiftRange(change.start, change.end, event.timeZone),
            })),
            sinceLabel: formatDate(watermark, 'dddd HH:mm'),
        };
    }

    /** Advances the volunteer's watermark to wall-clock time (matching `mutationDate`). */
    async acknowledge(): Promise<void> {
        const { hasTimeOffset, user } = this.#context;
        const nowMs = Temporal.Now.instant().epochMilliseconds;
        if (hasTimeOffset) {
            kDryRunChangesSeen.set(user.id, nowMs);
            return;
        }

        await writeUserSetting(user.id, kChangesSeenSettingKey, nowMs);
    }

    async #loadHistory(): Promise<ScheduleChangeHistoryEntry> {
        const { event } = this.#context;
        const cache = Cache.getInstance('ScheduleChangeHistory');
        const history: ScheduleChangeHistoryEntry | null | undefined =
            await cache.getOrInsert(event.id, async eventId => {
                const since = event.startTime
                    .withTimeZone(event.timeZone)
                    .subtract({ days: kLookbackDays });
                const inputs = await loadScheduleChangeInputs(eventId, since);
                return { ...inputs, latestByUserId: buildLatestMutationMap(inputs.logs) };
            });

        return history ?? { logs: [], currentByScheduleId: new Map(), latestByUserId: new Map() };
    }
}
