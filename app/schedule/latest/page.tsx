// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import db, { tEvents } from '@lib/database';

/**
 * The <LatestSchedulePage> component redirects signed-in volunteers to their schedule for the most
 * recent event they have access to. Unauthenticated visitors on animecon.team are forwarded to
 * stewards.team/schedule/latest in case they hold an active session there; everyone else is
 * redirected to the homepage.
 */
export default async function LatestSchedulePage() {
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

            if (!!eventSlug)
                redirect(`/schedule/${eventSlug}/schedule`);
        }

        redirect('/');
    }

    // The animecon.team URL is used in WhatsApp messaging templates, so unauthenticated visitors
    // landing on it are forwarded to stewards.team in case they hold an active session there.
    const environment = await determineEnvironment();
    if (environment?.domain === 'animecon.team')
        redirect('https://stewards.team/schedule/latest');

    redirect('/');
}
