// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { Avatar } from '@components/Avatar';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { VolunteerAvatar } from './VolunteerAvatar';
import { VolunteerContactActions } from './VolunteerContactActions';
import { VolunteerRemindersCard, type VolunteerRemindersConfig } from './VolunteerRemindersCard';
import { VolunteerSchedule } from './VolunteerSchedule';
import { getVolunteerSchedule } from '../lib/data/volunteerScheduleData';
import { parsePositiveId } from '../lib/format';
import { readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/access';

/**
 * Route parameters accepted by `<VolunteerSchedulePage>`. When `id` is omitted, the signed-in
 * volunteer's own schedule is loaded.
 */
interface VolunteerScheduleParams {
    event: string;
    id?: string;
}

/**
 * Loads the signed-in volunteer's reminder configuration when the feature is enabled and the
 * volunteer has eligible shifts (or favourited events when included).
 */
async function loadVolunteerRemindersConfig(
    userId: number,
    hasEmail: boolean,
    hasPhoneNumber: boolean,
    hasShifts: boolean,
    hasFavourites: boolean): Promise<VolunteerRemindersConfig | undefined>
{
    const globalSettings = await readSettings([
        'schedule-reminders-channel-email',
        'schedule-reminders-channel-sms',
        'schedule-reminders-channel-whatsapp',
        'schedule-reminders-include-favourites',
        'schedule-reminders-lead-minutes',
    ]);

    const emailEnabled = !!globalSettings['schedule-reminders-channel-email'];
    const smsEnabled = !!globalSettings['schedule-reminders-channel-sms'];
    const whatsappEnabled = !!globalSettings['schedule-reminders-channel-whatsapp'];
    const includeFavourites = !!globalSettings['schedule-reminders-include-favourites'];
    const isEligible = hasShifts || (includeFavourites && hasFavourites);

    if ((!emailEnabled && !smsEnabled && !whatsappEnabled) || !isEligible)
        return undefined;

    const userSettings = await readUserSettings(userId, [
        'user-schedule-reminder-channel',
    ], /* disableFallback= */ true);

    const configuredLeadMinutes = globalSettings['schedule-reminders-lead-minutes'];
    const leadMinutes = configuredLeadMinutes && configuredLeadMinutes > 0
        ? configuredLeadMinutes
        : 30;

    const storedChannel = userSettings['user-schedule-reminder-channel'];
    const channel =
        storedChannel === 'email' && emailEnabled
            ? 'email'
            : storedChannel === 'sms' && smsEnabled
                ? 'sms'
                : storedChannel === 'whatsapp' && whatsappEnabled
                    ? 'whatsapp'
                    : 'off';

    return {
        channel,
        emailEnabled,
        hasEmail,
        hasPhoneNumber,
        includeFavourites,
        leadMinutes,
        smsEnabled,
        whatsappEnabled,
    };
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

    const reminders = schedule.isSelf
        ? await loadVolunteerRemindersConfig(
            scheduleContext.user.id,
            !!scheduleContext.user.username,
            !!schedule.phoneNumber,
            schedule.hasShifts,
            schedule.hasFavourites)
        : undefined;

    const actions = reminders ? (
        <VolunteerRemindersCard config={reminders} eventSlug={scheduleContext.event.slug} />
    ) : !schedule.isSelf && schedule.phoneNumber ? (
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
            <VolunteerSchedule
                eventSlug={scheduleContext.event.slug}
                schedule={schedule} />
        </Page>
    );
}
