// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Legacy index route redirecting `/schedule/[event]/events` to `/schedule/[event]`.
 */
export default async function ScheduleEventsIndexRedirectPage(
    props: PageProps<'/schedule/[event]/events'>)
{
    const { event } = await props.params;
    redirect(`/schedule/${event}`);
}
