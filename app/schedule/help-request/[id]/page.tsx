// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import { getAuthenticationContext } from '@lib/auth';
import { parsePositiveId } from '../../[event]/lib/format';
import db, { tDisplaysRequests, tEvents, tTeams, tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

/**
 * Redirects signed-in users with `event.help-requests` permission to the event-specific help
 * request detail page identified by `id` (used in WhatsApp notification links).
 */
export default async function EventlessHelpRequestPageWithId(
    props: PageProps<'/schedule/help-request/[id]'>)
{
    const { access, user } = await getAuthenticationContext();
    if (!user)
        redirect('/');

    const params = await props.params;
    const requestId = parsePositiveId(params.id);
    if (!requestId)
        notFound();

    const event = await db.selectFrom(tDisplaysRequests)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tDisplaysRequests.requestEventId))
        .where(tDisplaysRequests.requestId.equals(requestId))
        .selectOneColumn(tEvents.eventSlug)
        .executeSelectNoneOrOne();

    if (!event)
        notFound();

    if (!access.can('event.help-requests', { event }))
        redirect('/');

    const environment = await db.selectFrom(tEvents)
        .innerJoin(tUsersEvents)
            .on(tUsersEvents.eventId.equals(tEvents.eventId)
                .and(tUsersEvents.userId.equals(user.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tUsersEvents.teamId))
        .where(tEvents.eventSlug.equals(event))
        .selectOneColumn(tTeams.teamEnvironment)
        .limit(1)
        .executeSelectNoneOrOne();

    const target = `/schedule/${event}/help-requests/${requestId}`;
    if (environment)
        redirect(`https://${environment}${target}`);
    else
        redirect(target);
}
