// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Legacy route alias redirecting `/schedule2/[event]/shifts` to `/schedule2/[event]/schedule`.
 */
export default async function ScheduleShiftsRedirectPage(
    props: PageProps<'/schedule2/[event]/shifts'>)
{
    const { event } = await props.params;
    redirect(`/schedule2/${event}/schedule`);
}
