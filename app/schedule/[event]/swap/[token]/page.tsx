// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

import { getSchedulePath } from '../../lib/navigationTypes';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Legacy route forwarding old `/swap/[token]` links to `/schedule/swap/[token]`.
 */
export default async function LegacyShiftSwapRedirectPage(
    props: PageProps<'/schedule/[event]/swap/[token]'>)
{
    const { event: eventSlug, token } = await props.params;
    await requireScheduleAccess(eventSlug);
    redirect(getSchedulePath(eventSlug, `/schedule/swap/${token}`));
}
