// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation'

import Box from '@mui/material/Box';

import { Markdown } from '@components/Markdown';
import { RegistrationContentContainer } from '../registration/RegistrationContentContainer';
import { RegistrationLayout } from '../registration/RegistrationLayout';
import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import { getBuildHash } from '@lib/BuildHash';
import { getStaticContent } from '@lib/Content';

/**
 * Root component for the /private page, which lists the GDPR and data collection policies of the
 * AnimeCon volunteer manager. The policies are stored in the database and rendered using Markdown
 * to make updating them - where needed - easier.
 */
export default async function PrivacyPage() {
    const environment = await determineEnvironment();
    if (!environment)
        notFound();

    const { user } = await getAuthenticationContext();

    const content = await getStaticContent([ 'privacy' ]);
    if (!content)
        notFound();

    return (
        <RegistrationLayout buildHash={getBuildHash()} environment={environment}>
            <RegistrationContentContainer title="GDPR & Data Sharing Policies" user={user}>
                <Box sx={{ p: 2 }}>
                    <Markdown content={content.markdown} />
                </Box>
            </RegistrationContentContainer>
        </RegistrationLayout>
    );
}

export const metadata: Metadata = {
    title: 'GDPR & Data Sharing Policies | AnimeCon Volunteering Teams',
};
