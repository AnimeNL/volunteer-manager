// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { notFound } from 'next/navigation';

import AccessTimeIcon from '@mui/icons-material/AccessTime';

import { Header, HeaderTextSlot } from '../components/Header';
import { Page, SuspenseReveal } from '../components/Page';
import { VolunteerSchedule, VolunteerScheduleSkeleton } from '../volunteers/VolunteerSchedule';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getVolunteerSchedule } from '../lib/data/volunteerData';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

/**
 * Loads the signed-in volunteer's own schedule for the requested event.
 */
const loadOwnSchedule = cache(async (params: Promise<{ event: string }>) => {
    const { event: eventSlug } = await params;
    const scheduleContext = await requireScheduleAccess(eventSlug);
    const schedule = await getVolunteerSchedule(scheduleContext, scheduleContext.user.id);
    if (!schedule)
        return undefined;

    return { eventSlug: scheduleContext.event.slug, schedule };
});

/**
 * Authenticates the request behind `<Suspense>` and renders the signed-in volunteer's schedule.
 */
async function OwnScheduleContent(props: { params: Promise<{ event: string }> }) {
    const data = await loadOwnSchedule(props.params);
    if (!data)
        notFound();

    return <VolunteerSchedule eventSlug={data.eventSlug} schedule={data.schedule} />;
}

/**
 * Personal volunteer schedule page for the schedule portal.
 */
export default function SchedulePage(props: PageProps<'/schedule2/[event]/schedule'>) {
    return (
        <Page
            header={
                <Header
                    description={
                        <HeaderTextSlot
                            resolve={async () =>
                                (await loadOwnSchedule(props.params))?.schedule.subtitle || null}
                            width={140} />
                    }
                    icon={ <AccessTimeIcon /> }
                    title="Your schedule" />
            }>
            <SuspenseReveal fallback={ <VolunteerScheduleSkeleton /> }>
                <OwnScheduleContent params={props.params} />
            </SuspenseReveal>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Your schedule', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
