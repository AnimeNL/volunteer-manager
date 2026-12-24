// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { redirect, unauthorized } from 'next/navigation';

import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import { resolveLatestEventSlug } from '../resolveLatestEventSlug';

/**
 * Redirects signed-in volunteers to their schedule for the most recent visible event they have
 * access to. Unauthenticated visitors on `animecon.team` are forwarded to
 * `stewards.team/schedule/latest` in case they hold an active session there; everyone else
 * receives an in-place 401 so the destination URL survives sign-in.
 */
export default async function LatestSchedulePage() {
    const authenticationContext = await getAuthenticationContext();
    if (authenticationContext.user) {
        const eventSlug = await resolveLatestEventSlug(authenticationContext);
        if (eventSlug)
            redirect(`/schedule/${eventSlug}/schedule`);

        redirect('/');
    }

    // The animecon.team URL is used in WhatsApp messaging templates, so unauthenticated visitors
    // landing on it are forwarded to stewards.team in case they hold an active session there.
    const environment = await determineEnvironment();
    if (environment?.domain === 'animecon.team')
        redirect('https://stewards.team/schedule/latest');

    unauthorized();
}
