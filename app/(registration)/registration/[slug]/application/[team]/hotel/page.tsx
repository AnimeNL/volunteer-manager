// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { forbidden, notFound } from 'next/navigation';

import { default as MuiLink } from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';

import { AvailabilityWarning } from '../AvailabilityWarning';
import { FormProvider } from '@components/FormProvider';
import { HotelConfirmation } from './HotelConfirmation';
import { HotelPreferences } from './HotelPreferences';
import { Markdown } from '@components/Markdown';
import { generatePortalMetadataFn } from '../../../../generatePortalMetadataFn';
import { getApplicationContext } from '../getApplicationContext';
import { getHotelPreferenceContext }
    from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceContext';
import { getStaticContent } from '@lib/Content';

import { updateHotelPreferences } from '@app/admin/events/[event]/[team]/volunteers/[volunteer]/preferences/PreferenceActions';

/**
 * The <EventApplicationHotelsPage> component serves the ability for users to select which hotel
 * they would like to stay in during the event. Not all volunteers have the ability to make this
 * selection, as the number of available hotel rooms is limited.
 */
export default async function EventApplicationHotelsPage(
    props: PageProps<'/registration/[slug]/application/[team]/hotel'>)
{
    const { access, event, team, user } = await getApplicationContext(props);

    const hotelContext = await getHotelPreferenceContext({
        canOverride: access.can('event.hotels', { event: event.slug }),
        eventId: event.id,
        teamId: team.id,
        userId: user.id,
    });

    if (!hotelContext)
        notFound();

    if (hotelContext.accessState === 'forbidden')
        forbidden();

    const { bookings, currentTime, preferences, rooms, settings } = hotelContext;
    const locked = hotelContext.accessState === 'locked';

    const content = await getStaticContent([ 'registration', 'application', 'hotel' ], {
        substitutions: {
            firstName: user.nameOrFirstName,
        },
    });

    const action = updateHotelPreferences.bind(null, user.id, event.slug, team.slug);

    return (
        <Stack spacing={2} sx={{ p: 2 }}>

            { !settings.detailsPublished &&
                <Alert severity="warning">
                    Details about the available hotel rooms have not been published yet, which may
                    result in this page appearing incomplete or broken.
                </Alert> }

            { !bookings &&
                <AvailabilityWarning currentTime={currentTime} window={settings.availability} /> }

            { !!content && <Markdown content={content.markdown} /> }

            { !!bookings && <HotelConfirmation eventId={event.id} userId={user.id} /> }

            { (!!settings.eligible || !!bookings) &&
                <FormProvider action={action} defaultValues={preferences}>
                    <HotelPreferences eventDate={event.startTime.toString()}
                                      readOnly={locked} rooms={rooms} />
                </FormProvider> }

            <MuiLink component={Link} href={`/registration/${event.slug}/application/${team.slug}`}>
                « Back to your registration
            </MuiLink>
        </Stack>
    );
}

export const generateMetadata = generatePortalMetadataFn('Hotel preferences');
