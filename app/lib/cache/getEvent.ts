// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from './Types';
import { Cache } from './Cache';
import { getBlobUrl } from '@lib/database/BlobStore';
import { getUrlSlug } from './getUrlSlug';
import db, { tEvents, tStorage } from '@lib/database';

/**
 * Returns basic information about the given `event` uniquely identified by either its ID or slug.
 * Will in most cases return cached information, but might end up issuing a database query.
 */
export async function getEvent(event: number | string): Promise<CachedEvent | undefined> {
    let slug: string;
    if (typeof event === 'string') {
        slug = event;
    } else {
        slug = (await getUrlSlug({ event }))!;
        if (!slug)
            return undefined;
    }

    const cache = Cache.getInstance('EventCache');
    const cached = cache.get(slug);
    if (cached)
        return cached;

    const storageJoin = tStorage.forUseInLeftJoinAs('isj');
    const mapStorageJoin = tStorage.forUseInLeftJoinAs('msj');
    const record = await db.selectFrom(tEvents)
        .leftJoin(storageJoin)
            .on(storageJoin.fileId.equals(tEvents.eventIdentityId))
        .leftJoin(mapStorageJoin)
            .on(mapStorageJoin.fileId.equals(tEvents.eventMapId))
        .where(tEvents.eventSlug.equals(slug))
        .select({
            id: tEvents.eventId,
            slug: tEvents.eventSlug,
            name: tEvents.eventName,
            shortName: tEvents.eventShortName,
            imageUrl: storageJoin.fileHash,
            mapUrl: mapStorageJoin.fileHash,
            published: tEvents.eventHidden.equals(false),
            location: tEvents.eventLocation,
            startTime: tEvents.eventStartTime,
            endTime: tEvents.eventEndTime,
            timeZone: tEvents.eventTimezone,

            flags: {
                enableBuildUp: tEvents.availabilityBuildUp,
                enableHotel: tEvents.hotelEnabled,
                enableKnowledgeBase: tEvents.knowledgeEnabled,
                enableRefunds: tEvents.refundEnabled,
                enableTearDown: tEvents.availabilityTearDown,
                enableTraining: tEvents.trainingEnabled,
            },

            integrations: {
                anPlanFestivalId: tEvents.eventFestivalId,
                weeztixEventId: tEvents.eventWeeztixGuid,
                yourTicketProviderEventId: tEvents.eventYtpEventId,
                yourTicketProviderExternalEventId: tEvents.eventYtpExternalEventId,
            },

            tickets: {
                provider: tEvents.ticketsProvider,
                enableAutoGrant: tEvents.ticketsAutoGrantEnabled,
                enableAutoRevoke: tEvents.ticketsAutoRevokeEnabled,
                volunteerTicketId: tEvents.ticketsAutoGrantTicketId,
                weeztixScannerGuid: tEvents.eventWeeztixScannerGuid,
                weeztixShopGuid: tEvents.eventWeeztixShopGuid,
                weeztixVolunteerTicketGuid: tEvents.eventWeeztixVolunteerTicketGuid,
            },
        })
        .executeSelectNoneOrOne();

    if (!record)
        return undefined;

    const result: CachedEvent = {
        ...record,
        imageUrl: getBlobUrl(record.imageUrl),
        mapUrl: getBlobUrl(record.mapUrl),
    };

    cache.set(slug, result);
    return result;
}
