// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

import { getAuthenticationContext } from '@lib/auth';
import db, { tEvents } from '@lib/database';

/**
 * Redirects signed-in volunteers to the overview page of the most recent visible event they are
 * participating in, or to the homepage otherwise.
 */
export default async function EventlessSchedulePage() {
    const authenticationContext = await getAuthenticationContext();
    if (authenticationContext.user) {
        const participatingEvents = [ ...authenticationContext.events.keys() ];
        if (participatingEvents.length > 0) {
            const eventSlug = await db.selectFrom(tEvents)
                .where(tEvents.eventHidden.equals(/* false= */ 0))
                    .and(tEvents.eventSlug.in(participatingEvents))
                .selectOneColumn(tEvents.eventSlug)
                .orderBy(tEvents.eventStartTime, 'desc')
                .limit(1)
                .executeSelectNoneOrOne();

            if (eventSlug)
                redirect(`/schedule2/${eventSlug}`);
        }
    }

    redirect('/');
}
