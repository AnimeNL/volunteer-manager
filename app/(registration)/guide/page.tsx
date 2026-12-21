// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Metadata } from 'next';
import { forbidden, notFound } from 'next/navigation'

import Box from '@mui/material/Box';

import { Markdown } from '@components/Markdown';
import { RegistrationContentContainer } from '../registration/RegistrationContentContainer';
import { RegistrationLayout } from '../registration/RegistrationLayout';
import { determineEnvironment } from '@lib/Environment';
import { getBuildHash } from '@lib/BuildHash';
import { getStaticContent } from '@lib/Content';
import { requireAuthenticationContext } from '@lib/auth';

/**
 * Root component for the /guide page, which displays the personalised Volunteer Guide. The goal
 * of this guide is to answer the most frequently asked questions by participating volunteers.
 */
export default async function GuidePage(props: PageProps<'/guide'>) {
    const searchParams = await props.searchParams;

    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const authenticationContext = await requireAuthenticationContext();
    if (!authenticationContext.events.size)
        forbidden();

    let guideTeamSlug: string | undefined;
    if (typeof searchParams['environment'] === 'string') {
        guideTeamSlug = searchParams['environment'];
    } else {
        // TODO: This is a very fragile way of determining the most recent team
        const mostRecentEventSlug = [ ...authenticationContext.events.keys() ].sort().pop();
        const teams = mostRecentEventSlug
            ? authenticationContext.events.get(mostRecentEventSlug)
            : undefined;

        if (teams)
            [ guideTeamSlug ] = teams;
    }

    const contentOptions = {
        substitutions: {
            name: authenticationContext.user.displayName || authenticationContext.user.firstName,
        },
    };

    const globalContent = await getStaticContent([ 'guide/common' ], contentOptions);
    const envContent = guideTeamSlug
        ? await getStaticContent([ `guide/${guideTeamSlug}` ], contentOptions)
        : undefined;

    if (!globalContent)
        notFound();

    return (
        <RegistrationLayout buildHash={getBuildHash()} environment={environment}>
            <RegistrationContentContainer title="Volunteering Guide"
                                          user={authenticationContext.user}>
                { !!envContent &&
                    <Box sx={{ p: 2, pb: 0 }}>
                        <Markdown content={envContent.markdown} />
                    </Box> }
                <Box sx={{ p: 2 }}>
                    <Markdown content={globalContent.markdown} />
                </Box>
            </RegistrationContentContainer>
        </RegistrationLayout>
    );
}

export const metadata: Metadata = {
    title: 'Volunteering Guide | AnimeCon Volunteering Teams',
};
