// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import { writeUserSetting } from '@lib/UserSettings';

import { kTemporalPlainDateTime } from '@lib/ZodHelpers';

/**
 * Zod schema describing the data accepted by `updateScheduleTimeOffset`.
 */
const kUpdateScheduleTimeOffsetData = z.object({
    dateTime: kTemporalPlainDateTime.nullable(),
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
        return { refresh: true, success: true };
    });
}
