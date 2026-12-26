// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import { determineEnvironment } from '@lib/Environment';
import { getEnvironmentContext } from '@lib/EnvironmentContext';

import { kRegistrationStatus } from '@lib/database';

/**
 * Redirects signed-in volunteers from `/registration/[slug]/application/availability` to the
 * availability page of the first team they are part of for that event. Returns 404 for visitors
 * who are not signed in or are not part of an enabled team for the event.
 */
export default async function EventApplicationAvailabilityRedirectPage(
    props: PageProps<'/registration/[slug]/application/availability'>)
{
    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const context = await getEnvironmentContext(environment);
    if (!context.user)
        notFound();

    const params = await props.params;
    const event = context.events.find(event => event.slug === params.slug);
    if (!event)
        notFound();

    const enabledTeams = new Set(event.teams.map(team => team.slug));
    const application = event.applications.find(
        application =>
            application.status === kRegistrationStatus.Accepted &&
            enabledTeams.has(application.team));

    if (!application)
        notFound();

    redirect(`/registration/${event.slug}/application/${application.team}/availability`);
}
