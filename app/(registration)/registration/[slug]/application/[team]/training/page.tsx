// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { forbidden, notFound } from 'next/navigation';

import { default as MuiLink } from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import HistoryEduIcon from '@mui/icons-material/HistoryEdu';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { AvailabilityWarning } from '../AvailabilityWarning';
import { FormProvider } from '@components/FormProvider';
import { FormSubmitButton } from '@components/FormSubmitButton';
import { Markdown } from '@components/Markdown';
import { TrainingConfirmation } from './TrainingConfirmation';
import { TrainingForm } from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/TrainingForm';
import { generatePortalMetadataFn } from '../../../../generatePortalMetadataFn';
import { getApplicationContext } from '../getApplicationContext';
import { getStaticContent } from '@lib/Content';
import { getTrainingPreferenceContext }
    from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceContext';

import { updateTrainingPreferences }
    from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceActions';

/**
 * The <EventApplicationTrainingPage> component serves the ability for users to select which
 * training session they would like to participate in, if any. Not all volunteers are eligible
 * to participate in the trainings.
 */
export default async function EventApplicationTrainingPage(
    props: PageProps<'/registration/[slug]/application/[team]/training'>)
{
    const { access, event, team, user } = await getApplicationContext(props);

    const trainingContext = await getTrainingPreferenceContext({
        canOverride: access.can('event.trainings', { event: event.slug }),
        eventId: event.id,
        teamId: team.id,
        userId: user.id,
    });

    if (!trainingContext)
        notFound();

    if (trainingContext.accessState === 'forbidden')
        forbidden();

    const { assignment, currentTime, preferences, settings, trainings } = trainingContext;
    const locked = trainingContext.accessState === 'locked';

    const content = await getStaticContent([ 'registration', 'application', 'training' ], {
        substitutions: {
            firstName: user.nameOrFirstName,
        },
    });

    const action = updateTrainingPreferences.bind(null, user.id, event.slug, team.slug);

    return (
        <Stack spacing={2} sx={{ p: 2 }}>

            { !settings.detailsPublished &&
                <Alert severity="warning">
                    Details about the available training sessions have not been published yet, which
                    may result in this page appearing incomplete or broken.
                </Alert> }

            { !assignment?.confirmed &&
                <AvailabilityWarning currentTime={currentTime} window={settings.availability} /> }

            { !!content && <Markdown content={content.markdown} /> }

            { !!assignment?.confirmed &&
                <TrainingConfirmation timezone={settings.timezone}
                                      training={assignment.training} /> }

            { (!!settings.eligible || !!preferences?.trainingId) &&
                <>
                    <Typography variant="h5">
                        Your training preferences
                    </Typography>

                    { !!locked &&
                        <Alert severity="warning" sx={{ mt: '8px !important' }}>
                            { !assignment?.trainingId &&
                                'You\'re confirmed to skip this year\'s training ' }
                            { !!assignment?.trainingId && 'Your participation has been confirmed ' }
                            so your preferences are now locked in. If you have any questions, just
                            send us an email!
                        </Alert> }

                    <FormProvider action={action} defaultValues={preferences}>
                        <TrainingForm readOnly={locked} trainings={trainings} />
                        { !locked &&
                            <FormSubmitButton callToAction="Update my preferences" sx={{ mt: 2 }}
                                              startIcon={ <HistoryEduIcon /> } /> }
                    </FormProvider>
                </> }

            <MuiLink component={Link} href={`/registration/${event.slug}/application/${team.slug}`}>
                « Back to your registration
            </MuiLink>

        </Stack>
    );
}

export const generateMetadata = generatePortalMetadataFn('Training preferences');
