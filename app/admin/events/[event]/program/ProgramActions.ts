// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { ScheduleCache } from '@app/api/event/schedule/ScheduleCache';
import { executeServerAction } from '@lib/serverAction';
import { invalidateCache } from '@lib/cache';
import { kCommunicationData, sendCommunication }
    from '@app/admin/components/CommunicationDialog/sendCommunication';
import { requireAuthenticationWithEvent } from '@lib/auth';
import { serializeMapPolygon } from '@lib/map/MapPolygon';
import db, { tActivities, tActivitiesAreas, tActivitiesLocations, tActivitiesLogs }
    from '@lib/database';

import { kMapPolygonSchema } from '@lib/map/MapPolygon';
import { kMutation, kMutationSeverity } from '@lib/database/Types';

/**
 * Server Action that will be invoked by the <CommunicationIconButton> component when a message
 * should be sent to an activity's owner on the user's behalf.
 */
export async function sendCommunicationToActivityOwner(
    eventId: number, activityId: number, subject?: string, message?: string)
{
    return executeServerAction({ subject, message }, kCommunicationData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventId, {
                permission: 'volunteers.program-requests',
                operation: 'update',
            });

        const festivalId = event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        const activity = await db.selectFrom(tActivities)
            .where(tActivities.activityFestivalId.equals(festivalId))
                .and(tActivities.activityId.equals(activityId))
                .and(tActivities.activityDeleted.isNull())
            .select({
                id: tActivities.activityId,
                helpRequested: tActivities.activityHelpNeeded.equals(/* true= */ 1),
                requestAssignee: tActivities.activityRequestAssignee,
                reportToEmail: tActivities.activityReportToEmail,
                reportToName: tActivities.activityReportToName,
            })
            .executeSelectNoneOrOne();

        if (!activity?.reportToEmail || !activity.reportToName)
            notFound();

        await sendCommunication({
            sender: props.user,
            recipient: activity.reportToEmail,
            subject: data.subject,
            message: data.message,
            metadata: {
                eventId: event.id,
                promptId: 'program-activity-check-in',
            },
        });

        let mutationFields: string | undefined;

        // Auto-assign the help requested field to the |props.user| given that they've reached out
        // to the event owner. This optimises yet another human step away from the process.
        if (activity.helpRequested && !activity.requestAssignee) {
            await db.update(tActivities)
                .set({
                    activityRequestAssignee: props.user.id,
                })
                .where(tActivities.activityId.equals(activityId))
                    .and(tActivities.activityFestivalId.equals(festivalId))
                .executeUpdate();

            mutationFields = 'assignee';
        }

        await db.insertInto(tActivitiesLogs)
            .set({
                festivalId,
                activityId: activity.id,
                mutation: kMutation.Contacted,
                mutationFields,
                mutationSeverity: kMutationSeverity.Important,
                mutationUserId: props.user.id,
                mutationDate: db.currentZonedDateTime(),
            })
            .executeInsert();

        return {
            success: true,
            refresh: true,
            message: 'The e-mail has been sent, thank you for keeping them in the loop!',
        };
    });
}

/**
 * Payload accepted by `updateProgramPolygon`.
 */
const kUpdateProgramPolygonData = z.object({
    entityName: z.string().nonempty(),
    id: z.number().int().positive(),
    kind: z.enum([ 'area', 'location' ]),
    polygon: kMapPolygonSchema.nullable(),
});

/**
 * Server Action that updates or clears the map polygon associated with an event area or location.
 */
export async function updateProgramPolygon(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kUpdateProgramPolygonData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        const festivalId = event.integrations?.anPlanFestivalId;
        if (!festivalId)
            notFound();

        const serialized = serializeMapPolygon(data.polygon);
        let affectedRows = 0;

        if (data.kind === 'area') {
            affectedRows = await db.update(tActivitiesAreas)
                .set({
                    areaPolygon: serialized,
                    areaUpdated: db.currentZonedDateTime(),
                })
                .where(tActivitiesAreas.areaFestivalId.equals(festivalId))
                    .and(tActivitiesAreas.areaId.equals(data.id))
                    .and(tActivitiesAreas.areaDeleted.isNull())
                .executeUpdate();
        } else {
            affectedRows = await db.update(tActivitiesLocations)
                .set({
                    locationPolygon: serialized,
                    locationUpdated: db.currentZonedDateTime(),
                })
                .where(tActivitiesLocations.locationFestivalId.equals(festivalId))
                    .and(tActivitiesLocations.locationId.equals(data.id))
                    .and(tActivitiesLocations.locationDeleted.isNull())
                .executeUpdate();
        }

        if (!affectedRows)
            return { success: false, error: 'Unable to update the map polygon.' };

        ScheduleCache.clear('program', festivalId);
        invalidateCache('event.program', { festivalId });

        await db.insertInto(tActivitiesLogs)
            .set({
                festivalId,
                areaId: data.kind === 'area' ? data.id : undefined,
                locationId: data.kind === 'location' ? data.id : undefined,
                mutation: kMutation.Updated,
                mutationFields: 'map polygon',
                mutationSeverity: kMutationSeverity.Important,
                mutationUserId: props.user.id,
                mutationDate: db.currentZonedDateTime(),
            })
            .executeInsert();

        LogBuilder.for('UpdateProgramEntity')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                entity: data.entityName,
                entityType: data.kind,
            });

        return { success: true };
    });
}
