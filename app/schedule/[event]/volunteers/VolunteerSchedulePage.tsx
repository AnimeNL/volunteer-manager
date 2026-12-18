// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { Avatar } from '@components/Avatar';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { OpenShiftSelector } from '../schedule/open/OpenShiftSelector';
import { VolunteerAvatar } from './VolunteerAvatar';
import { VolunteerCalendarMenu } from './VolunteerCalendarMenu';
import { VolunteerContactActions } from './VolunteerContactActions';
import { VolunteerDirectory } from './VolunteerDirectory';
import { VolunteerRemindersMenu, type VolunteerRemindersConfig } from './VolunteerRemindersMenu';
import { VolunteerSchedule } from './VolunteerSchedule';
import { createCalendarSubscriptionToken } from '../ics/icsToken';
import { getSchedulePath } from '../lib/navigationTypes';
import { parsePositiveId } from '../lib/format';
import { readReminderSettings } from '@lib/reminders/ReminderSettings';
import { readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/access';
import db, { tUsers } from '@lib/database';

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
    const {
        emailEnabled, enabledChannels, includeFavourites, leadMinutes, smsEnabled, whatsappEnabled,
    } = await readReminderSettings();

    const isEligible = hasShifts || (includeFavourites && hasFavourites);
    if (!enabledChannels.size || !isEligible)
        return undefined;

    const userSettings = await readUserSettings(userId, [
        'user-schedule-reminder-channel',
    ], /* disableFallback= */ true);

    const storedChannel = userSettings['user-schedule-reminder-channel'];
    const channel = storedChannel && enabledChannels.has(storedChannel)
        ? storedChannel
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
    const schedule = await new VolunteerDirectory(scheduleContext).getSchedule(targetUserId);
    if (!schedule)
        notFound();

    const [ settings, openShiftCount, reminders, sessionToken ] = schedule.isSelf
        ? await Promise.all([
            readSettings([
                'schedule-enable-backup-offers',
                'schedule-enable-calendar-subscription',
            ]),
            new OpenShiftSelector(scheduleContext).countOpenShifts(),
            loadVolunteerRemindersConfig(
                scheduleContext.user.id,
                !!scheduleContext.user.username,
                !!schedule.phoneNumber,
                schedule.hasShifts,
                schedule.hasFavourites),
            db.selectFrom(tUsers)
                .where(tUsers.userId.equals(scheduleContext.user.id))
                .selectOneColumn(tUsers.sessionToken)
                .executeSelectNoneOrOne(),
        ])
        : [ undefined, 0, undefined, null ];

    const backupOffersEnabled = !!settings?.['schedule-enable-backup-offers'];
    const calendarEnabled = !!settings?.['schedule-enable-calendar-subscription'];

    const calendarPath = calendarEnabled && sessionToken !== null
        ? `${getSchedulePath(scheduleContext.event.slug, '/ics')}?u=${scheduleContext.user.id}` +
            `&t=${createCalendarSubscriptionToken(
                scheduleContext.event.slug, scheduleContext.user.id, sessionToken)}`
        : undefined;

    const actions = schedule.isSelf && (calendarPath || reminders) ? (
        <>
            { !!calendarPath && <VolunteerCalendarMenu subscriptionPath={calendarPath} /> }
            { !!reminders &&
                <VolunteerRemindersMenu
                    config={reminders}
                    eventSlug={scheduleContext.event.slug} /> }
        </>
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
                backupOffersEnabled={backupOffersEnabled}
                eventSlug={scheduleContext.event.slug}
                openShiftCount={openShiftCount}
                schedule={schedule} />
        </Page>
    );
}
