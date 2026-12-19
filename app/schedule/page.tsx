// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect } from 'next/navigation';

import { getAuthenticationContext } from '@lib/auth';
import { resolveLatestEventSlug } from './resolveLatestEventSlug';

/**
 * Redirects signed-in volunteers to the overview page of the most recent visible event they are
 * participating in, or to the homepage otherwise.
 */
export default async function EventlessSchedulePage() {
    const eventSlug = await resolveLatestEventSlug(await getAuthenticationContext());
    if (eventSlug)
        redirect(`/schedule/${eventSlug}`);

    redirect('/');
}
