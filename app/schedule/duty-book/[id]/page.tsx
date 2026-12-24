// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect, unauthorized } from 'next/navigation';

import { getAuthenticationContext } from '@lib/auth';
import { getScheduleAccess } from '../../[event]/lib/access';
import { getTeam } from '@lib/cache';
import { parsePositiveId } from '../../[event]/lib/format';
import db, { tDutyBook, tEvents } from '@lib/database';

/**
 * Redirects signed-in users to the event-specific Duty Book entry identified by `id`, expanding it
 * directly via query parameters. Verifies Duty Book and hidden-entry access before redirecting so
 * unauthorised callers never learn event slugs, team slugs, or domains.
 */
export default async function EventlessDutyBookPageWithId(
    props: PageProps<'/schedule/duty-book/[id]'>)
{
    const [ { user }, params ] = await Promise.all([
        getAuthenticationContext(),
        props.params,
    ]);
    if (!user)
        unauthorized();

    const incidentId = parsePositiveId(params.id);
    if (!incidentId)
        redirect('/');

    const incident = await db.selectFrom(tDutyBook)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tDutyBook.dutyBookEventId))
        .where(tDutyBook.dutyBookId.equals(incidentId)
            .and(tDutyBook.dutyBookDeleted.isNull()))
        .select({
            authorUserId: tDutyBook.dutyBookUserId,
            event: tEvents.eventSlug,
            hidden: tDutyBook.dutyBookHidden.isNotNull(),
            teamId: tDutyBook.dutyBookTeamId,
        })
        .executeSelectNoneOrOne();

    if (!incident)
        redirect('/');

    const scheduleAccess = await getScheduleAccess(incident.event);
    if (!scheduleAccess?.volunteers.canSeeDutyBook(incident.teamId))
        redirect('/');

    if (incident.hidden &&
        incident.authorUserId !== user.id &&
        !scheduleAccess.volunteers.canReadHiddenDutyBook(incident.teamId))
    {
        redirect('/');
    }

    const teamSlug = scheduleAccess.eventState?.volunteers.getTeam(incident.teamId)?.slug;
    if (!teamSlug)
        redirect('/');

    const domain = (await getTeam(incident.teamId))?.domain;
    const target = `/schedule/${incident.event}/duty-book?team=${teamSlug}&incident=${incidentId}`;
    if (domain)
        redirect(`https://${domain}${target}`);
    else
        redirect(target);
}
