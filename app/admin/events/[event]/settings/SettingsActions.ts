// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import type { UpdatableRow } from 'ts-sql-query';
import { type ZodType, z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { createTicketService } from '@lib/tickets';
import { executeServerAction } from '@lib/serverAction';
import { getEvent, invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEvent } from '@lib/auth';
import { storeBlobData } from '@lib/database/BlobStore';
import db, { tEvents, tUsersEventsPreferencesRefunds } from '@lib/database';

import { kEventAvailabilityStatus, kEventTicketProvider, kFileType } from '@lib/database';
import { kTemporalZonedDateTime } from '@lib/ZodHelpers';

/**
 * Server Action through which refund requests can be anonymized. This permanently deletes data.
 */
export async function anonymizeRefundRequests(eventSlug: string) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'root');

        // This intentionally affects all versions, to avoid older variants of the data sticking
        // around in our database. The intention of this functionality is for the data to be gone.
        const affectedRows = await db.update(tUsersEventsPreferencesRefunds)
            .set({
                refundAccountName: '(anonymized)',
                refundAccountIban: '(anonymized)',
            })
            .where(tUsersEventsPreferencesRefunds.eventId.equals(event.id))
            .executeUpdate();

        LogBuilder.for('AnonymizeRefundRequests')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName
            });

        return {
            success: true,
            message: 'All bank account data has been anonymized.',
        };
    });
}

/**
 * Server Action through which visitor tickets can be anonymized. This permanently deletes data.
 */
export async function anonymizeVisitorTickets(eventSlug: string) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'root');

        const service = await createTicketService(event.id);
        if (!service)
            return { success: false, error: 'No ticketing partner has been set up for this event' };

        const affectedRows = await service.anonymizeTickets();

        LogBuilder.for('AnonymizeVisitorTickets')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName
            });

        return {
            success: true,
            message: 'All visitor tickets have been anonymized.',
        };
    });
}

/**
 * Data that needs to be available to update an event's cover image.
 */
const kChangeEventImageData = z.object({
    imageData: z.string().nonempty(),
});

/**
 * Server Action through which an event's cover image can be updated.
 */
export async function changeEventImage(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kChangeEventImageData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        const eventIdentityId = await storeBlobData({
            bytes: Buffer.from(data.imageData, 'base64'),
            mimeType: 'image/png',
            type: kFileType.EventIdentity,
        });

        if (eventIdentityId === false)
            return { success: false, error: 'The event image could not be stored.' };

        const affectedRows = await db.update(tEvents)
            .set({ eventIdentityId })
            .where(tEvents.eventId.equals(event.id))
            .executeUpdate();

        invalidateCache('event', { eventId: event.id, eventSlug: event.slug });

        LogBuilder.for('UpdateEventImage')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName,
            });

        return { success: true };
    });
}

/**
 * MIME types accepted for uploaded festival base maps.
 */
const kMapImageMimeType = z.enum([ 'image/jpeg', 'image/png', 'image/webp' ]);

/**
 * Data accepted when updating or removing an event's festival map.
 */
const kChangeEventMapData = z.union([
    z.object({
        imageData: z.string().nonempty(),
        mimeType: kMapImageMimeType,
    }),
    z.object({
        imageData: z.null(),
    }),
]);

const kPngSignature = Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]);

/**
 * Verifies that `bytes` begins with the expected file signature for `mimeType`.
 */
function hasExpectedImageSignature(
    bytes: Buffer, mimeType: z.infer<typeof kMapImageMimeType>): boolean
{
    if (mimeType === 'image/png')
        return bytes.length >= 8 && bytes.subarray(0, 8).equals(kPngSignature);

    if (mimeType === 'image/jpeg')
        return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

    return bytes.length >= 12 &&
        bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
        bytes.subarray(8, 12).toString('ascii') === 'WEBP';
}

/**
 * Server Action through which an event's festival map can be uploaded or removed.
 */
export async function changeEventMap(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kChangeEventMapData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        let eventMapId: number | null = null;
        if (data.imageData !== null) {
            const bytes = Buffer.from(data.imageData, 'base64');
            if (!hasExpectedImageSignature(bytes, data.mimeType))
                return { success: false, error: 'The uploaded file is not a valid image.' };

            const storedId = await storeBlobData({
                bytes,
                mimeType: data.mimeType,
                type: kFileType.EventMap,
            });

            if (storedId === false)
                return { success: false, error: 'The festival map could not be stored.' };

            eventMapId = storedId;
        }

        const affectedRows = await db.update(tEvents)
            .set({ eventMapId })
            .where(tEvents.eventId.equals(event.id))
            .executeUpdate();

        invalidateCache('event', { eventId: event.id, eventSlug: event.slug });

        LogBuilder.for('UpdateEventMap')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
            });

        return { success: true };
    });
}

/**
 * Data that needs to be available to update an event's URL-safe slug.
 */
const kChangeEventSlugData = z.object({
    slug: z.string().min(4).max(12).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
        message: 'The slug may only contain (a-z), (0-9) and dashes.',
    }),
});

/**
 * Server Action through which an event's URL-safe slug can be updated.
 */
export async function changeEventSlug(existingEventSlug: string, formData: unknown) {
    return executeServerAction(formData, kChangeEventSlugData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, existingEventSlug, 'event.settings');

        if (data.slug === event.slug)
            return { success: true };

        const possibleDuplicatedSlugEvent = await getEvent(data.slug);
        if (!!possibleDuplicatedSlugEvent) {
            return {
                success: false,
                error: `${possibleDuplicatedSlugEvent.shortName} already uses this slug.`
            };
        }

        const affectedRows = await db.update(tEvents)
            .set({
                eventSlug: data.slug,
            })
            .where(tEvents.eventId.equals(event.id)
                .and(tEvents.eventSlug.equals(existingEventSlug)))
            .executeUpdate();

        invalidateCache('event.slug', {
            eventId: event.id,
            eventSlug: data.slug,
            previousSlug: event.slug,
        });

        LogBuilder.for('UpdateEventSlug')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName,
                oldSlug: event.slug,
                newSlug: data.slug,
            });

        return { success: true };
    });
}

/**
 * Server Action through which an event can be published or unpublished.
 */
export async function publishEvent(eventSlug: string) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        const affectedRows = await db.update(tEvents)
            .set({
                eventHidden: event.published,
            })
            .where(tEvents.eventId.equals(event.id)
                .and(tEvents.eventHidden.equals(!event.published)))
            .executeUpdate();

        invalidateCache('event.visibility', { eventId: event.id, eventSlug: event.slug });

        LogBuilder.for('UpdateEventPublicationStatus')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName,
                status: event.published ? 'Suspended' : 'Published',
            });

        return { success: true, close: true, refresh: true };
    });
}

type EventSettingsLogType = 'basic' | 'feature' | 'integration' | 'ticketing' | 'Weeztix';

/**
 * Invalidates a cached Weeztix ticket data target for the event identified by `eventSlug`.
 */
async function refreshEventTicketingCache(
    eventSlug: string, target: 'weeztix' | 'weeztixTicketTypes')
{
    return executeServerAction({ /* none */ }, z.object(), async (_data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        invalidateCache('event.tickets', { eventSlug: event.slug, target });

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Executes an authenticated event settings update, invalidates the relevant caches, and records
 * an `UpdateEventSettings` audit log entry when rows were modified.
 */
async function updateEventSettings<T extends ZodType>(
    eventSlug: string,
    formData: unknown,
    options: {
        cacheScope?: 'event' | 'event.identity';
        invalidateTicketTypes?: boolean;
        logType: EventSettingsLogType;
        schema: T;
    },
    buildUpdate: (data: z.output<T>) => UpdatableRow<typeof tEvents>)
{
    return executeServerAction(formData, options.schema, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, 'event.settings');

        const affectedRows = await db.update(tEvents)
            .set(buildUpdate(data))
            .where(tEvents.eventId.equals(event.id))
            .executeUpdate();

        invalidateCache(
            options.cacheScope ?? 'event', { eventId: event.id, eventSlug: event.slug });

        if (options.invalidateTicketTypes) {
            invalidateCache(
                'event.tickets', { eventSlug: event.slug, target: 'weeztixTicketTypes' });
        }

        LogBuilder.for('UpdateEventSettings')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                type: options.logType,
            });

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Data that needs to be available to update an event's features.
 */
const kEventFeaturesData = z.object({
    availabilityStatus: z.enum(kEventAvailabilityStatus),
    hotelEnabled: z.boolean(),
    knowledgeEnabled: z.boolean(),
    refundEnabled: z.boolean(),
    trainingEnabled: z.boolean(),
    availabilityBuildUp: z.boolean(),
    availabilityTearDown: z.boolean(),
});

/**
 * Server Action through which an event's available features can be updated.
 */
export async function updateEventFeatures(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        logType: 'feature',
        schema: kEventFeaturesData,
    }, data => ({
        eventAvailabilityStatus: data.availabilityStatus,
        hotelEnabled: data.hotelEnabled,
        knowledgeEnabled: data.knowledgeEnabled,
        refundEnabled: data.refundEnabled,
        trainingEnabled: data.trainingEnabled,
        availabilityBuildUp: data.availabilityBuildUp,
        availabilityTearDown: data.availabilityTearDown,
    }));
}

/**
 * Data that needs to be available to update an event's identity.
 */
const kEventIdentityData = z.object({
    endTime: kTemporalZonedDateTime,
    eventTimingPublished: z.boolean(),
    location: z.string().nullish(),
    name: z.string().nonempty(),
    shortName: z.string().nonempty(),
    startTime: kTemporalZonedDateTime,
    timezone: z.string(),
});

/**
 * Server Action through which an event's identity can be updated.
 */
export async function updateEventIdentity(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        cacheScope: 'event.identity',
        logType: 'basic',
        schema: kEventIdentityData,
    }, data => ({
        eventEndTime: data.endTime,
        eventLocation: data.location,
        eventName: data.name,
        eventShortName: data.shortName,
        eventStartTime: data.startTime,
        eventTimezone: data.timezone,
        eventTimingPublished: data.eventTimingPublished,
    }));
}

/**
 * Data that needs to be available to update an event's associated services.
 */
const kEventIntegrationsData = z.object({
    anplanFestivalId: z.number().nullish(),
    anplanHotelRoomForm: z.url().nullish(),
});

/**
 * Server Action through which an event's integrations can be updated.
 */
export async function updateEventIntegrations(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        logType: 'integration',
        schema: kEventIntegrationsData,
    }, data => ({
        eventFestivalId: data.anplanFestivalId,
        eventHotelRoomForm: data.anplanHotelRoomForm?.trim() || null,
    }));
}

/**
 * Data that needs to be available to update an event's ticketing provider.
 */
const kEventTicketingProviderData = z.object({
    provider: z.enum(kEventTicketProvider).or(z.literal('')).nullish(),
});

/**
 * Server Action through which an event's ticketing partner can be updated.
 */
export async function updateEventTicketingProvider(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        logType: 'ticketing',
        schema: kEventTicketingProviderData,
    }, data => ({
        ticketsProvider: data.provider || null,
    }));
}

/**
 * Server Action through which an event's cached Weeztix options can be refreshed.
 */
export async function refreshEventTicketingWeeztix(eventSlug: string) {
    return refreshEventTicketingCache(eventSlug, 'weeztix');
}

/**
 * Data that needs to be available to update an event's Weeztix ticketing configuration.
 */
const kEventTicketingWeeztixData = z.object({
    eventGuid: z.string().nullish(),
    scannerGuid: z.string().nullish(),
    shopGuid: z.string().nullish(),
});

/**
 * Server Action through which an event's Weeztix configuration can be updated.
 */
export async function updateEventTicketingWeeztix(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        invalidateTicketTypes: true,
        logType: 'Weeztix',
        schema: kEventTicketingWeeztixData,
    }, data => ({
        eventWeeztixGuid: data.eventGuid || null,
        eventWeeztixScannerGuid: data.scannerGuid || null,
        eventWeeztixShopGuid: data.shopGuid || null,
    }));
}

/**
 * Data that needs to be available to update an event's Weeztix automation configuration.
 */
const kEventTicketingWeeztixAutomationData = z.object({
    guestTicketGuid: z.string().nullish(),
    vendorTicketGuid: z.string().nullish(),
    volunteerTicketGuid: z.string().nullish(),
});

/**
 * Server Action through which an event's Weeztix automation configuration can be updated.
 */
export async function updateEventTicketingWeeztixAutomation(
    eventSlug: string, formData: unknown)
{
    return updateEventSettings(eventSlug, formData, {
        logType: 'Weeztix',
        schema: kEventTicketingWeeztixAutomationData,
    }, data => ({
        eventWeeztixGuestTicketGuid: data.guestTicketGuid || null,
        eventWeeztixVendorTicketGuid: data.vendorTicketGuid || null,
        eventWeeztixVolunteerTicketGuid: data.volunteerTicketGuid || null,
    }));
}

/**
 * Server Action through which an event's cached Weeztix ticket types can be refreshed.
 */
export async function refreshEventTicketingWeeztixAutomation(eventSlug: string) {
    return refreshEventTicketingCache(eventSlug, 'weeztixTicketTypes');
}

/**
 * Data that needs to be available to update an event's YourTicketProvider configuration.
 */
const kEventTicketingYtpData = z.object({
    ytpEventId: z.number().or(z.literal('')).nullish(),
    ytpExternalEventId: z.string().nullish(),
});

/**
 * Server Action through which an event's YourTicketProvider configuration can be updated.
 */
export async function updateEventTicketingYtp(eventSlug: string, formData: unknown) {
    return updateEventSettings(eventSlug, formData, {
        logType: 'ticketing',
        schema: kEventTicketingYtpData,
    }, data => ({
        eventYtpEventId: data.ytpEventId || null,
        eventYtpExternalEventId: data.ytpExternalEventId || null,
    }));
}

/**
 * Data that needs to be available to update an event's ticketing automation toggle.
 */
const kEventTicketingAutomationToggleData = z.object({
    enabled: z.boolean(),
});

/**
 * Server Action through which an event's ticketing automation toggles can be updated.
 */
export async function updateEventTicketingAutomationToggle(
    eventSlug: string, type: 'autoGrant' | 'autoRevoke', formData: unknown)
{
    return updateEventSettings(eventSlug, formData, {
        logType: 'ticketing',
        schema: kEventTicketingAutomationToggleData,
    }, data => type === 'autoGrant'
        ? { ticketsAutoGrantEnabled: data.enabled }
        : { ticketsAutoRevokeEnabled: data.enabled });
}
