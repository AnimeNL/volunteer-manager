// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { Avatar } from '@components/Avatar';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { VolunteerAvatar } from './VolunteerAvatar';
import { VolunteerContactActions } from './VolunteerContactActions';
import { VolunteerSchedule } from './VolunteerSchedule';
import { getVolunteerSchedule } from '../lib/data/volunteerScheduleData';
import { parsePositiveId } from '../lib/format';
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
 * Shared page shell rendering a volunteer's profile header and day-grouped schedule, used by both
 * `/volunteers/[id]` and `/schedule` (for the signed-in volunteer).
 */
export async function VolunteerSchedulePage(props: { params: Promise<VolunteerScheduleParams> }) {
    const { event: eventSlug, id } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);

    let volunteerId: number | undefined;
    if (id !== undefined) {
        volunteerId = parsePositiveId(id);
        if (!volunteerId)
            notFound();
    }

    const targetUserId = volunteerId ?? scheduleContext.user.id;
    const schedule = await getVolunteerSchedule(scheduleContext, targetUserId);
    if (!schedule)
        notFound();

    const actions = !schedule.isSelf && schedule.phoneNumber ? (
        <VolunteerContactActions name={schedule.name} phoneNumber={schedule.phoneNumber} />
    ) : undefined;

    const leading = schedule.canEditAvatar && schedule.id !== undefined ? (
        <VolunteerAvatar avatar={schedule.avatar} name={schedule.name} userId={schedule.id} />
    ) : (
        <Avatar src={schedule.avatar}>
            {schedule.name}
        </Avatar>
    );

    return (
        <Page
            header={
                <Header
                    actions={actions}
                    description={schedule.subtitle || undefined}
                    leading={leading}
                    title={schedule.name} />
            }>
            <VolunteerSchedule eventSlug={scheduleContext.event.slug} schedule={schedule} />
        </Page>
    );
}
