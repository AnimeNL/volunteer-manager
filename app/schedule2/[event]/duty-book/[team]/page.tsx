// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import { getSchedulePath } from '../../lib/navigationTypes';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Redirects legacy team-scoped Duty book URLs to the unified Duty book page filtered by team.
 */
export default async function ScheduleDutyBookTeamPage(
    props: PageProps<'/schedule2/[event]/duty-book/[team]'>)
{
    const { event: eventSlug, team } = await props.params;
    const { event, volunteers } = await requireScheduleAccess(eventSlug);
    if (!volunteers.canSeeDutyBook(team))
        notFound();

    const target = getSchedulePath(event.slug, `/duty-book?team=${encodeURIComponent(team)}`);
    redirect(target);
}
