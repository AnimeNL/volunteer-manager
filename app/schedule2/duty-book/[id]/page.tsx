// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import { getAuthenticationContext } from '@lib/auth';
import { parsePositiveId } from '../../[event]/lib/format';
import db, { tDutyBook, tEvents, tTeams } from '@lib/database';

/**
 * Redirects signed-in users to the event-specific Duty Book entry identified by `id`, expanding it
 * directly via query parameters.
 */
export default async function EventlessDutyBookPageWithId(
    props: PageProps<'/schedule2/duty-book/[id]'>)
{
    const { user } = await getAuthenticationContext();
    if (!user)
        redirect('/');

    const params = await props.params;
    const incidentId = parsePositiveId(params.id);
    if (!incidentId)
        notFound();

    const incident = await db.selectFrom(tDutyBook)
        .innerJoin(tEvents)
            .on(tEvents.eventId.equals(tDutyBook.dutyBookEventId))
        .innerJoin(tTeams)
            .on(tTeams.teamId.equals(tDutyBook.dutyBookTeamId))
        .where(tDutyBook.dutyBookId.equals(incidentId))
            .and(tDutyBook.dutyBookDeleted.isNull())
        .select({
            environment: tTeams.teamEnvironment,
            event: tEvents.eventSlug,
            team: tTeams.teamSlug,
        })
        .executeSelectNoneOrOne();

    if (!incident)
        notFound();

    const target =
        `/schedule2/${incident.event}/duty-book?team=${incident.team}&incident=${incidentId}`;
    if (incident.environment)
        redirect(`https://${incident.environment}${target}`);
    else
        redirect(target);
}
