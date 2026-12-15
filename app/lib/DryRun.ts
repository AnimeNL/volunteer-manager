// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { readSettings } from './Settings';
import { readUserSettings } from './UserSettings';

/**
 * Resolved global dry-run configuration for the schedule portal and background tasks.
 */
export interface ScheduleDryRunState {
    enabled: boolean;
    offsetSeconds: number;
}

/**
 * Source of the active schedule clock offset.
 */
export type ScheduleTimeOffsetSource = 'none' | 'dry-run' | 'user';

/**
 * Minimal logger interface accepted by `shouldSkipTaskForDryRun()`.
 */
interface DryRunTaskLogger {
    info: (message: string) => void;
}

/**
 * Reads the global schedule dry-run configuration from system settings. When dry run mode is
 * disabled, `offsetSeconds` is always normalised to `0`.
 */
export async function readScheduleDryRunState(): Promise<ScheduleDryRunState> {
    const settings = await readSettings([
        'schedule-dry-run-enabled',
        'schedule-dry-run-time-offset-seconds',
    ]);

    const enabled = Boolean(settings['schedule-dry-run-enabled']);
    const rawOffset = settings['schedule-dry-run-time-offset-seconds'];
    const offsetSeconds = enabled && typeof rawOffset === 'number' && Number.isFinite(rawOffset)
        ? Math.trunc(rawOffset)
        : 0;

    return { enabled, offsetSeconds };
}

/**
 * Returns whether `userId` has opted in to participate in dry-run mode.
 */
export async function isDryRunParticipant(userId?: number): Promise<boolean> {
    if (!userId)
        return false;

    const settings = await readUserSettings(
        userId, [ 'user-schedule-dry-run-participant' ], /* disableFallback= */ true);

    return Boolean(settings['user-schedule-dry-run-participant']);
}

/**
 * Checks whether an outgoing messaging task should bail out because global dry-run mode is active
 * and the recipient is not participating in the dry run. Logs an informative message when skipping.
 */
export async function shouldSkipTaskForDryRun(
    params: {
        channel: string;
        recipient: string;
        targetUserId?: number;
    },
    log: DryRunTaskLogger): Promise<boolean>
{
    const { enabled } = await readScheduleDryRunState();
    if (!enabled)
        return false;

    if (await isDryRunParticipant(params.targetUserId))
        return false;

    const targetLabel = params.targetUserId
        ? `user #${params.targetUserId} (${params.recipient})`
        : params.recipient;

    log.info(
        `Dry run mode is active and ${targetLabel} is not participating; skipping ` +
        `${params.channel} delivery.`);
    return true;
}

/**
 * Resolves the effective schedule portal clock given the wall-clock time, global dry-run state,
 * and an optional per-user time offset override.
 *
 * Precedence: per-user override > global dry-run offset > wall clock.
 */
export function resolveEffectiveScheduleTime(params: {
    dryRun: ScheduleDryRunState;
    timeZone: string;
    userOffsetSeconds?: number;
    wallClockNow: Temporal.ZonedDateTime;
}): {
    currentTime: Temporal.ZonedDateTime;
    globalDryRunTime?: Temporal.ZonedDateTime;
    timeOffsetSource: ScheduleTimeOffsetSource;
} {
    const wallInstant = params.wallClockNow.toInstant();
    const globalDryRunTime = params.dryRun.enabled
        ? wallInstant.add({ seconds: params.dryRun.offsetSeconds })
            .toZonedDateTimeISO(params.timeZone)
        : undefined;

    if (typeof params.userOffsetSeconds === 'number') {
        return {
            currentTime: wallInstant.add({ seconds: params.userOffsetSeconds })
                .toZonedDateTimeISO(params.timeZone),
            globalDryRunTime,
            timeOffsetSource: 'user',
        };
    }

    if (globalDryRunTime) {
        return {
            currentTime: globalDryRunTime,
            globalDryRunTime,
            timeOffsetSource: 'dry-run',
        };
    }

    return {
        currentTime: wallInstant.toZonedDateTimeISO(params.timeZone),
        timeOffsetSource: 'none',
    };
}
