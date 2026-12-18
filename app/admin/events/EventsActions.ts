// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { forbidden } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { getEvent, invalidateCache } from '@lib/cache';
import { requireAuthentication } from '@lib/auth';
import db, { tEvents } from '@lib/database';

import { kAnyEvent } from '@lib/auth/access';
import { kEventAvailabilityStatus } from '@lib/database';
import { kTemporalZonedDateTime } from '@lib/ZodHelpers';

/**
 * Zod type that describes the data required when creating an event.
 */
const kCreateEventData = z.object({
    name: z.string().nonempty(),
    shortName: z.string().nonempty(),
    slug: z.string().nonempty(),
    startTime: kTemporalZonedDateTime,
    endTime: kTemporalZonedDateTime,
});

/**
 * Server action that creates an event with the given `formData`.
 */
export async function createEvent(formData: unknown) {
    return executeServerAction(formData, kCreateEventData, async (data, props) => {
        const { access } = await requireAuthentication(props.authenticationContext, {
            permission: 'event.settings',
            scope: { event: kAnyEvent },
        });

        const settingsGrant = access.query('event.settings', { event: kAnyEvent });
        if (settingsGrant?.result !== 'granted' ||
            (settingsGrant.scope !== 'global' && settingsGrant.scope?.event !== kAnyEvent))
        {
            forbidden();
        }

        if (data.slug.length < 4 || data.slug.length > 12)
            return { success: false, error: 'The slug must be between 4 and 12 characters long.' };

        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug))
            return { success: false, error: 'The slug may only contain (a-z), (0-9) and dashes.' };

        const existingEvent = await getEvent(data.slug);
        if (existingEvent) {
            return {
                success: false,
                error: `That slug is already used by ${existingEvent.shortName}`,
            };
        }

        const insertId = await db.insertInto(tEvents)
            .set({
                eventName: data.name,
                eventShortName: data.shortName,
                eventSlug: data.slug,
                eventHidden: true,
                eventTimezone: 'Europe/Amsterdam',
                eventStartTime: data.startTime,
                eventEndTime: data.endTime,
                eventTimingPublished: false,
                eventAvailabilityStatus: kEventAvailabilityStatus.Unavailable,
            })
            .executeInsert();

        invalidateCache('event.identity', { eventSlug: data.slug });

        LogBuilder.for('CreateEvent')
            .withCondition(!!insertId)
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                event: data.shortName,
            });

        return {
            success: true,
            redirect: `/admin/events/${data.slug}/settings`,
        };
    });
}
