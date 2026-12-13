// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Legacy index route redirecting `/schedule/[event]/locations` to `/schedule/[event]`.
 */
export default async function ScheduleLocationsIndexRedirectPage(
    props: PageProps<'/schedule/[event]/locations'>)
{
    const { event } = await props.params;
    redirect(`/schedule/${event}`);
}
