// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { notFound } from 'next/navigation';

import Skeleton from '@mui/material/Skeleton';

import { Avatar } from '@components/Avatar';
import { Header, HeaderAsyncSlot, HeaderTextSlot } from '../../components/Header';
import { Page, SuspenseReveal } from '../../components/Page';
import { VolunteerSchedule, VolunteerScheduleSkeleton } from '../VolunteerSchedule';
import { createScheduleMetadataFn, parsePositiveId } from '../../lib/generateScheduleMetadata';
import { getVolunteerSchedule } from '../../lib/data/volunteerData';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';

/**
 * Loads the authenticated volunteer profile and schedule for the requested route parameters.
 */
const loadVolunteerSchedule = cache(async (params: Promise<{ event: string; id: string }>) => {
    const { event: eventSlug, id } = await params;
    const volunteerId = parsePositiveId(id);
    if (!volunteerId)
        return undefined;

    const scheduleContext = await requireScheduleAccess(eventSlug);
    const schedule = await getVolunteerSchedule(scheduleContext, volunteerId);
    if (!schedule)
        return undefined;

    return { eventSlug: scheduleContext.event.slug, schedule };
});

/**
 * Authenticates the request behind `<Suspense>` and renders the volunteer's day-grouped schedule.
 */
async function VolunteerScheduleContent(props: { params: Promise<{ event: string; id: string }> }) {
    const data = await loadVolunteerSchedule(props.params);
    if (!data)
        notFound();

    return <VolunteerSchedule eventSlug={data.eventSlug} schedule={data.schedule} />;
}

/**
 * Volunteer detail and schedule page for the schedule portal.
 */
export default function ScheduleVolunteerPage(
    props: PageProps<'/schedule2/[event]/volunteers/[id]'>)
{
    return (
        <Page
            header={
                <Header
                    description={
                        <HeaderTextSlot
                            resolve={async () =>
                                (await loadVolunteerSchedule(props.params))?.schedule.subtitle ||
                                null}
                            width={140} />
                    }
                    leading={
                        <HeaderAsyncSlot
                            fallback={ <Skeleton variant="circular" width={40} height={40} /> }
                            resolve={async () => {
                                const data = await loadVolunteerSchedule(props.params);
                                if (!data)
                                    return null;

                                return (
                                    <Avatar src={data.schedule.avatar}>
                                        {data.schedule.name}
                                    </Avatar>
                                );
                            }} />
                    }
                    title={
                        <HeaderTextSlot
                            resolve={async () =>
                                (await loadVolunteerSchedule(props.params))?.schedule.name ?? null}
                            width={150} />
                    } />
            }>
            <SuspenseReveal fallback={ <VolunteerScheduleSkeleton /> }>
                <VolunteerScheduleContent params={props.params} />
            </SuspenseReveal>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Volunteers', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
