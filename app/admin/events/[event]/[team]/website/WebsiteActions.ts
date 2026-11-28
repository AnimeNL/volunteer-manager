// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tEnvironments, tEnvironmentsEvents, tEvents } from '@lib/database';

import { kTemporalZonedDateTime } from '@lib/ZodHelpers';

/**
 * The data associated with website settings for a particular environment and event.
 */
const kWebsiteSettingsData = z.object({
    /**
     * Moment in time, if any, at which we'll start to accept applications.
     */
    acceptApplicationsStart: kTemporalZonedDateTime.nullish(),

    /**
     * Moment in time, if any, at which applications will no longer be accepted.
     */
    acceptApplicationsEnd: kTemporalZonedDateTime.nullish(),

    /**
     * Moment in time, if any, at which the registration portal will be published.
     */
    publishContentStart: kTemporalZonedDateTime.nullish(),

    /**
     * Moment in time, if any, at which the registration portal will cease to be available.
     */
    publishContentEnd: kTemporalZonedDateTime.nullish(),

    /**
     * Moment in time, if any, at which the schedule portal will be available.
     */
    publishPortalStart: kTemporalZonedDateTime.nullish(),

    /**
     * Moment in time, if any, at which the schedule portal will be closed again.
     */
    publishPortalEnd: kTemporalZonedDateTime.nullish(),
});

/**
 * Server Action called when website settings for a particular event and environment are being
 * updated by a lead. Changes will take effect immediately.
 */
export async function updateSettings(eventSlug: string, teamSlug: string, formData: unknown) {
    return executeServerAction(formData, kWebsiteSettingsData, async (data, props) => {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug);

        if (!team.flags.managesContent)
            notFound();

        const eventId = event.id;
        const environmentId = team.environmentId;

        const dbInstance = db;

        const metadata = await dbInstance.selectFrom(tEvents)
            .innerJoin(tEnvironments)
                .on(tEnvironments.environmentId.equals(environmentId))
            .where(tEvents.eventId.equals(eventId))
            .select({
                domain: tEnvironments.environmentDomain,
                eventName: tEvents.eventName,
            })
            .executeSelectNoneOrOne();

        if (!metadata)
            notFound();

        await dbInstance.insertInto(tEnvironmentsEvents)
            .set({
                environmentId, eventId,
                environmentAcceptApplicationsStart: data.acceptApplicationsStart,
                environmentAcceptApplicationsEnd: data.acceptApplicationsEnd,
                environmentPublishContentStart: data.publishContentStart,
                environmentPublishContentEnd: data.publishContentEnd,
                environmentPublishPortalStart: data.publishPortalStart,
                environmentPublishPortalEnd: data.publishPortalEnd,
            })
            .onConflictDoUpdateSet({
                environmentAcceptApplicationsStart: data.acceptApplicationsStart,
                environmentAcceptApplicationsEnd: data.acceptApplicationsEnd,
                environmentPublishContentStart: data.publishContentStart,
                environmentPublishContentEnd: data.publishContentEnd,
                environmentPublishPortalStart: data.publishPortalStart,
                environmentPublishPortalEnd: data.publishPortalEnd,
            })
            .executeInsert();

        invalidateCache('event.teams', { eventId, eventSlug: event.slug });

        LogBuilder.for('UpdateWebsiteSettings')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record(metadata);

        return { success: true, refresh: true };
    });
}
