// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { forbidden } from 'next/navigation';

import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { TimeOffsetForm } from './TimeOffsetForm';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

/**
 * Developer settings page for the schedule portal.
 */
export default async function ScheduleSettingsPage(
    props: PageProps<'/schedule2/[event]/settings'>)
{
    const { event: eventSlug } = await props.params;
    const { access, currentTime, event, user } = await requireScheduleAccess(eventSlug);
    if (!access.can('event.settings', { event: event.slug }))
        forbidden();

    const userSettings = await readUserSettings(
        user.id, [ 'user-schedule-time-offset-seconds' ], /* disableFallback= */ true);

    const hasOverride = typeof userSettings['user-schedule-time-offset-seconds'] === 'number';
    const initialDateTime = formatDate(currentTime, 'YYYY-MM-DD[T]HH:mm');

    return (
        <Page
            header={
                <Header
                    description="Developer-only overrides for testing the schedule portal."
                    icon={ <SettingsOutlinedIcon /> }
                    title="Developer settings" />
            }>
            <Card>
                <CardContent>
                    <TimeOffsetForm
                        eventSlug={event.slug}
                        hasOverride={hasOverride}
                        initialDateTime={initialDateTime}
                        timeZone={event.timeZone} />
                </CardContent>
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Developer settings', { event: 'event' });
