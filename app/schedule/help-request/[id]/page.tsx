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
    const [ { access, user }, params ] = await Promise.all([
        getAuthenticationContext(),
        props.params,
    ]);
    if (!user)
        redirect('/');

    const requestId = parsePositiveId(params.id);
    if (!requestId)
        notFound();

    const usersEventsJoin = tUsersEvents.forUseInLeftJoin();
    const teamsJoin = tTeams.forUseInLeftJoin();

    const row = await db.selectFrom(tDisplaysRequests)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tDisplaysRequests.requestEventId))
        .leftJoin(usersEventsJoin)
            .on(usersEventsJoin.eventId.equals(tEvents.eventId)
                .and(usersEventsJoin.userId.equals(user.id))
                .and(usersEventsJoin.registrationStatus.equals(kRegistrationStatus.Accepted)))
        .leftJoin(teamsJoin)
            .on(teamsJoin.teamId.equals(usersEventsJoin.teamId))
        .where(tDisplaysRequests.requestId.equals(requestId))
        .select({
            environment: teamsJoin.teamEnvironment,
            event: tEvents.eventSlug,
        })
        .limit(1)
        .executeSelectNoneOrOne();

    if (!row)
        notFound();

    if (!access.can('event.help-requests', { event: row.event }))
        redirect('/');

    const target = `/schedule/${row.event}/help-requests/${requestId}`;
    if (row.environment)
        redirect(`https://${row.environment}${target}`);
    else
        redirect(target);
}
