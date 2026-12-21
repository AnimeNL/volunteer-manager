// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';

import { ErrorPageClientReporter } from './ErrorPageClientReporter';
import { ExportLayout } from '@app/(tools)/exports/[slug]/ExportLayout';
import { Markdown } from '@components/Markdown';
import { RegistrationContentContainer } from '@app/(registration)/registration/RegistrationContentContainer';
import { RegistrationLayout } from './(registration)/registration/RegistrationLayout';
import { RegistrationTheme } from './(registration)/RegistrationTheme';
import { determineEnvironment } from '@lib/Environment';
import { getAuthenticationContext } from '@lib/auth';
import { getBuildHash } from '@lib/BuildHash';
import { getStaticContent } from '@lib/Content';

/**
 * Title to display on the page detailing that a fatal error has occurred.
 */
const kFatalErrorTitle = 'Whoops! Something went very wrong…';

/**
 * Message to display on the page detailing that a fatal error has occurred.
 */
const kFatalErrorContent =
    'Something went very wrong and the page you requested is currently not available. Don\'t ' +
    'worry, it\'s not you, it\'s us. Please let us know that this happened, and we\'ll be happy ' +
    'to help out.';

/**
 * Props accepted by the ErrorPage component.
 */
interface ErrorPageProps {
    /**
     * The HTTP status code matching the error that was thrown.
     */
    statusCode: 401 | 403 | 404;
}

/**
 * Root component shown when an error has occurred, as indicated by the given status code in the
 * `props`. No detailed information is provided.
 *
 * Note that a peculiarity in Next.js, at least as of v16, is that all error pages will be included
 * as part of a full (initial) page load. Given that we support three error pages, this code will be
 * called trice, as opposed to on demand when an actual error is necessary.
 *
 * This is relevant in case of automated reporting, as well as server load considerations when there
 * is a need for one or more database queries.
 */
export async function ErrorPage(props: ErrorPageProps) {
    const environment = await determineEnvironment();
    if (!environment) {
        return (
            <RegistrationTheme>
                <ExportLayout eventName="AnimeCon Volunteering Teams">
                    <Paper sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="h5">
                            {kFatalErrorTitle}
                        </Typography>
                        <Typography variant="body1" sx={{ textWrap: 'balance', py: 1 }}>
                            {kFatalErrorContent}
                        </Typography>
                    </Paper>
                </ExportLayout>
            </RegistrationTheme>
        );
    }

    const { user } = await getAuthenticationContext();

    const content = await getStaticContent([ `errors/${props.statusCode}` ]) || {
        title: kFatalErrorTitle,
        markdown: kFatalErrorContent,
    };

    return (
        <RegistrationTheme themeColours={environment.colours}>
            <RegistrationLayout buildHash={getBuildHash()} environment={environment}>
                <RegistrationContentContainer title={content.title} user={user}>
                    <Box sx={{ p: 2 }}>
                        <Markdown content={content.markdown} />
                    </Box>
                    <ErrorPageClientReporter statusCode={props.statusCode} />
                </RegistrationContentContainer>
            </RegistrationLayout>
        </RegistrationTheme>
    );
}
