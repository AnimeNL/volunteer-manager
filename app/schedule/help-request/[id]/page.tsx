// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect, unauthorized } from 'next/navigation';

import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import { getEventState } from '@lib/event';
import { getTeam } from '@lib/cache';
import { parsePositiveId } from '../../[event]/lib/format';
import db, { tDisplaysRequests, tEvents } from '@lib/database';

/**
 * Redirects signed-in users with `event.help-requests` permission straight to the event-specific
 * help requests feed with `request` highlighted (used in WhatsApp notification links). Preserves
 * the current host when it already matches one of the lead’s team domains.
 */
export default async function EventlessHelpRequestPageWithId(
    props: PageProps<'/schedule/help-request/[id]'>)
{
    const [ { access, user }, params ] = await Promise.all([
        getAuthenticationContext(),
        props.params,
    ]);
    if (!user)
        unauthorized();

    const requestId = parsePositiveId(params.id);
    if (!requestId)
        redirect('/');

    const row = await db.selectFrom(tDisplaysRequests)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tDisplaysRequests.requestEventId))
        .where(tDisplaysRequests.requestId.equals(requestId))
        .select({
            event: tEvents.eventSlug,
        })
        .limit(1)
        .executeSelectNoneOrOne();

    if (!row || !access.can('event.help-requests', { event: row.event }))
        redirect('/');

    const [ currentEnvironment, eventState ] = await Promise.all([
        determineEnvironment(),
        getEventState(row.event),
    ]);

    const participations = eventState?.volunteers.getVolunteer(user.id)?.participations ?? [];
    const teamIds = [ ...new Set(participations.map(p => p.teamId)) ].sort((a, b) => a - b);
    const teams = await Promise.all(teamIds.map(teamId => getTeam(teamId)));
    const domains = teams
        .map(team => team?.domain)
        .filter((domain): domain is string => !!domain);

    const target = `/schedule/${row.event}/help-requests?request=${requestId}`;
    if (currentEnvironment?.domain && domains.includes(currentEnvironment.domain))
        redirect(target);

    if (domains[0])
        redirect(`https://${domains[0]}${target}`);

    redirect(target);
}
