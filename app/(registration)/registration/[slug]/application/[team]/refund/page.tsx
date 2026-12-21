// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';

import { default as MuiLink } from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import Typography from '@mui/material/Typography';

import { FormProvider } from '@components/FormProvider';
import { FormSubmitButton } from '@components/FormSubmitButton';
import { Markdown } from '@components/Markdown';
import { RefundForm } from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/RefundForm';
import { formatDate } from '@lib/Temporal';
import { generatePortalMetadataFn } from '../../../../generatePortalMetadataFn';
import { getApplicationContext } from '../getApplicationContext';
import { getRefundPreferenceContext }
    from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceContext';
import { getStaticContent } from '@lib/Content';

import { updateRefundPreferences }
    from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceActions';

/**
 * The <EventApplicationRefundPage> component allows volunteers to request a refund for their ticket
 * after the event has finished. Availability of this page is time limited.
 */
export default async function EventApplicationRefundPage(
    props: PageProps<'/registration/[slug]/application/[team]/refund'>)
{
    const { event, team, user } = await getApplicationContext(props);

    const { refundRequestsEnd, refundRequestsStart, request, state } =
        await getRefundPreferenceContext({
            eventId: event.id,
            userId: user.id,
        });

    const contentPath = [ 'registration', 'application' ];
    const contentSlug: Record<typeof state, string> = {
        available: 'refund',
        requested: 'refund',
        'too-early': 'refund-early',
        'too-late': 'refund-late',
        unavailable: 'refund-unavailable',
    };

    const substitutions: Record<string, string> = {
        event: event.shortName,
        firstName: user.nameOrFirstName,
    };

    if (refundRequestsStart && refundRequestsEnd) {
        substitutions.refundRequestsStart = formatDate(refundRequestsStart, 'dddd, MMMM D');
        substitutions.refundRequestsEnd = formatDate(refundRequestsEnd, 'dddd, MMMM D');
    }

    const content = await getStaticContent([ ...contentPath, contentSlug[state] ], {
        substitutions,
    });

    // ---------------------------------------------------------------------------------------------

    const action = updateRefundPreferences.bind(null, user.id, event.slug, team.slug);

    const readOnly = state !== 'available';

    return (
        <Box sx={{ p: 2 }}>
            { !!content && <Markdown content={content.markdown} /> }

{ /*
            <Collapse in={!!request} unmountOnExit>
                <RefundConfirmation refund={request} />
            </Collapse>
   */ }

            { (!!request || state === 'available') &&
                <FormProvider action={action} defaultValues={request}>
                    <Box sx={{ mt: 1 }}>

                        <Typography variant="h5">
                            Request a ticket refund
                        </Typography>

                        { readOnly &&
                            <Alert severity="warning" sx={{ mt: 1, mb: 2 }}>
                                Great news! Your request has been received, so your preferences have
                                been locked in. Please e-mail us for any further changes!
                            </Alert> }

                        { !readOnly &&
                            <Typography sx={{ mt: 1, mb: 2 }}>
                                Your ticket number can be found in the confirmation e-mail you
                                received when you purchased it. Double check that the information
                                you enter is correct.
                            </Typography> }

                        <Grid container spacing={2}>
                            <RefundForm readOnly={readOnly} />
                        </Grid>

                    </Box>
                    { state === 'available' &&
                        <FormSubmitButton callToAction="Request a ticket refund"
                                          startIcon={ <MonetizationOnIcon /> } sx={{ mt: 2 }} /> }
                </FormProvider> }

            <Box sx={{ pt: 2 }}>
                <MuiLink component={Link}
                         href={`/registration/${event.slug}/application/${team.slug}`}>
                    « Back to your registration
                </MuiLink>
            </Box>

        </Box>
    );
}

export const generateMetadata = generatePortalMetadataFn('Ticket refunds');
