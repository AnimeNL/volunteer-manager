// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import { getSchedulePath } from '../../lib/navigationTypes';
import { parsePositiveId } from '../../lib/format';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Redirects `/schedule2/[event]/help-requests/[id]` deep-links (including WhatsApp notification
 * redirects) onto the unified Help requests feed with that request highlighted or expanded.
 */
export default async function ScheduleHelpRequestPage(
    props: PageProps<'/schedule2/[event]/help-requests/[id]'>)
{
    const { event: eventSlug, id } = await props.params;
    const { event } = await requireScheduleAccess(eventSlug, { permission: 'event.help-requests' });

    const requestId = parsePositiveId(id);
    if (!requestId)
        notFound();

    redirect(`${getSchedulePath(event.slug, '/help-requests')}?request=${requestId}`);
}
