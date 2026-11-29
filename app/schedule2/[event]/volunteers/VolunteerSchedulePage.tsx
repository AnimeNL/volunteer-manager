// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { notFound } from 'next/navigation';

import IconButton from '@mui/material/IconButton';
import PhoneIcon from '@mui/icons-material/Phone';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import { Avatar } from '@components/Avatar';
import { Header, HeaderAsyncSlot, HeaderTextSlot } from '../components/Header';
import { Page, SuspenseReveal } from '../components/Page';
import { VolunteerSchedule, VolunteerScheduleSkeleton } from './VolunteerSchedule';
import { getVolunteerSchedule } from '../lib/data/volunteerData';
import { parsePositiveId } from '../lib/generateScheduleMetadata';
import { requireScheduleAccess } from '../lib/getScheduleAccess';

/**
 * Route parameters accepted by `<VolunteerSchedulePage>`. When `id` is omitted, the signed-in
 * volunteer's own schedule is loaded.
 */
interface VolunteerScheduleParams {
    event: string;
    id?: string;
}

/**
 * Request-cached loader resolving the target volunteer's profile and schedule across `<Header>`
 * slots and page content.
 */
const loadVolunteerSchedule = cache(async (params: Promise<VolunteerScheduleParams>) => {
    const { event: eventSlug, id } = await params;

    let volunteerId: number | undefined;
    if (id !== undefined) {
        volunteerId = parsePositiveId(id);
        if (!volunteerId)
            return undefined;
    }

    const scheduleContext = await requireScheduleAccess(eventSlug);
    const targetUserId = volunteerId ?? scheduleContext.user.id;
    const schedule = await getVolunteerSchedule(scheduleContext, targetUserId);
    if (!schedule)
        return undefined;

    return { eventSlug: scheduleContext.event.slug, schedule };
});

/**
 * Authenticates the request behind `<Suspense>` and renders the volunteer's day-grouped schedule.
 */
async function VolunteerScheduleContent(props: { params: Promise<VolunteerScheduleParams> }) {
    const data = await loadVolunteerSchedule(props.params);
    if (!data)
        notFound();

    return <VolunteerSchedule eventSlug={data.eventSlug} schedule={data.schedule} />;
}

/**
 * Shared page shell rendering a volunteer's profile header and day-grouped schedule, used by both
 * `/volunteers/[id]` and `/schedule` (for the signed-in volunteer).
 */
export function VolunteerSchedulePage(props: { params: Promise<VolunteerScheduleParams> }) {
    return (
        <Page
            header={
                <Header
                    actions={
                        <HeaderAsyncSlot
                            resolve={async () => {
                                const data = await loadVolunteerSchedule(props.params);
                                const phoneNumber = data?.schedule.phoneNumber;
                                if (!data || !phoneNumber)
                                    return null;

                                const whatsAppDigits = phoneNumber.replace(/[^\d]/g, '');
                                return (
                                    <Stack direction="row" spacing={0.25}>
                                        <Tooltip title="Give them a call">
                                            <IconButton
                                                aria-label={`Call ${data.schedule.name}`}
                                                color="primary"
                                                component="a"
                                                href={`tel:${phoneNumber}`}>
                                                <PhoneIcon />
                                            </IconButton>
                                        </Tooltip>
                                        { !!whatsAppDigits &&
                                            <Tooltip title="Send them a WhatsApp message">
                                                <IconButton
                                                    aria-label={
                                                        `Send ${data.schedule.name} a WhatsApp` +
                                                        ' message'
                                                    }
                                                    color="primary"
                                                    component="a"
                                                    href={`https://wa.me/${whatsAppDigits}`}
                                                    rel="noopener noreferrer"
                                                    target="_blank">
                                                    <WhatsAppIcon />
                                                </IconButton>
                                            </Tooltip> }
                                    </Stack>
                                );
                            }} />
                    }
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
