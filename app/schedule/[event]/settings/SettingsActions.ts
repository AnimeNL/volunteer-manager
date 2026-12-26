// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import { resetDryRunScheduleLastSeen } from '../lib/scheduleLastSeen';
import { writeUserSetting } from '@lib/UserSettings';

import { kTemporalPlainDateTime } from '@lib/ZodHelpers';

/**
 * Zod schema describing the data accepted by `updateScheduleTimeOffset`.
 */
const kUpdateScheduleTimeOffsetData = z.object({
    dateTime: kTemporalPlainDateTime.nullable(),
});

/**
 * Zod schema describing the data accepted by `updateDryRunParticipation`.
 */
const kUpdateDryRunParticipationData = z.object({
    participating: z.boolean(),
});

/**
 * Server Action persisting or clearing the signed-in developer's per-user schedule clock offset.
 */
export async function updateScheduleTimeOffset(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kUpdateScheduleTimeOffsetData, async (data, props) => {
        const { event } = await requireScheduleAccess(
            props.authenticationContext,
            eventSlug,
            { ignoreAvailabilityWindow: true, permission: 'event.settings' });

        const offsetSeconds = data.dateTime !== null
            ? Math.round(
                (data.dateTime.toZonedDateTime(event.timeZone).epochMilliseconds -
                    Temporal.Now.instant().epochMilliseconds) / 1000)
            : undefined;

        await writeUserSetting(props.user.id, 'user-schedule-time-offset-seconds', offsetSeconds);
        resetDryRunScheduleLastSeen(props.user.id);
        return { refresh: true, success: true };
    });
}

/**
 * Server Action opting the signed-in account in or out of schedule dry-run participation.
 */
export async function updateDryRunParticipation(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kUpdateDryRunParticipationData, async (data, props) => {
        await requireScheduleAccess(
            props.authenticationContext,
            eventSlug,
            { ignoreAvailabilityWindow: true, permission: 'event.settings' });

        await writeUserSetting(
            props.user.id,
            'user-schedule-dry-run-participant',
            data.participating ? true : undefined);

        return { refresh: true, success: true };
    });
}
