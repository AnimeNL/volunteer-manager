// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import db, { tEnvironments, tEnvironmentsEvents } from '@lib/database';

/**
 * Fallback hostname used when an event is not linked to an active environment.
 */
const kDefaultEventDomain = 'animecon.team';

/**
 * Resolves the canonical portal hostname for `eventId` from `tEnvironmentsEvents`, falling back to
 * `animecon.team` when none is configured.
 */
export async function resolveEventDomain(eventId: number): Promise<string> {
    const domain = await db.selectFrom(tEnvironmentsEvents)
        .innerJoin(tEnvironments)
            .on(tEnvironments.environmentId.equals(tEnvironmentsEvents.environmentId))
                .and(tEnvironments.environmentDeleted.isNull())
        .where(tEnvironmentsEvents.eventId.equals(eventId))
        .selectOneColumn(tEnvironments.environmentDomain)
        .orderBy(tEnvironments.environmentId, 'asc')
        .limit(1)
        .executeSelectNoneOrOne();

    return domain ?? kDefaultEventDomain;
}
