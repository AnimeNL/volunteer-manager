// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { AuthenticationContext } from '@lib/auth';
import db, { tEvents } from '@lib/database';

/**
 * Resolves the slug of the most recent visible event the signed-in visitor participates in.
 */
export async function resolveLatestEventSlug(
    authenticationContext: AuthenticationContext): Promise<string | undefined>
{
    if (!authenticationContext.user)
        return undefined;

    const participatingEvents = [ ...authenticationContext.events.keys() ];
    if (!participatingEvents.length)
        return undefined;

    return await db.selectFrom(tEvents)
        .where(tEvents.eventHidden.equals(false)
            .and(tEvents.eventSlug.in(participatingEvents)))
        .selectOneColumn(tEvents.eventSlug)
        .orderBy(tEvents.eventStartTime, 'desc')
        .limit(1)
        .executeSelectNoneOrOne() ?? undefined;
}
