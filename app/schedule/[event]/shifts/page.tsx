// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Legacy route alias redirecting `/schedule/[event]/shifts` to `/schedule/[event]/schedule`.
 */
export default async function ScheduleShiftsRedirectPage(
    props: PageProps<'/schedule/[event]/shifts'>)
{
    const { event } = await props.params;
    redirect(`/schedule/${event}/schedule`);
}
