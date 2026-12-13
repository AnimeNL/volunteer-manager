// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

/**
 * Legacy index route redirecting `/schedule2/[event]/locations` to `/schedule2/[event]`.
 */
export default async function ScheduleLocationsIndexRedirectPage(
    props: PageProps<'/schedule2/[event]/locations'>)
{
    const { event } = await props.params;
    redirect(`/schedule2/${event}`);
}
