// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

import { DryRunParticipationForm } from './DryRunParticipationForm';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { TimeOffsetForm } from './TimeOffsetForm';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { isDryRunParticipant } from '@lib/DryRun';
import { requireScheduleAccess } from '../lib/access';

/**
 * Developer settings page for the schedule portal.
 */
export default async function ScheduleSettingsPage(
    props: PageProps<'/schedule/[event]/settings'>)
{
    const { event: eventSlug } = await props.params;
    const { currentTime, event, globalDryRunTime, timeOffsetSource, user } =
        await requireScheduleAccess(
            eventSlug, { ignoreAvailabilityWindow: true, permission: 'event.settings' });

    const participating = await isDryRunParticipant(user.id);
    const initialDateTime = formatDate(currentTime, 'YYYY-MM-DD[T]HH:mm');

    return (
        <Page
            header={
                <Header
                    description="Developer-only overrides for testing the schedule portal."
                    icon={ <SettingsOutlinedIcon /> }
                    title="Developer settings" />
            }>
            { !!globalDryRunTime &&
                <Alert severity="warning">
                    Dry run mode is currently active (simulated time:{' '}
                    <strong>{formatDate(globalDryRunTime, 'ddd D MMM, HH:mm')}</strong>).
                    Schedule notifications are restricted to participating accounts.
                </Alert> }
            <Card>
                <CardContent>
                    <DryRunParticipationForm
                        eventSlug={event.slug}
                        initialParticipating={participating} />
                </CardContent>
            </Card>
            <Card>
                <CardContent>
                    <TimeOffsetForm
                        eventSlug={event.slug}
                        hasOverride={timeOffsetSource === 'user'}
                        initialDateTime={initialDateTime}
                        timeZone={event.timeZone} />
                </CardContent>
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Developer settings', { event: 'event' });
