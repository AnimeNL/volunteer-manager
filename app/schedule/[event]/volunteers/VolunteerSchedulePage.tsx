// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { Avatar } from '@components/Avatar';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { OpenShiftSelector } from '../schedule/open/OpenShiftSelector';
import { ScheduleChangeTracker } from '../schedule/ScheduleChangeTracker';
import { VolunteerAvatar } from './VolunteerAvatar';
import { VolunteerCalendarMenu } from './VolunteerCalendarMenu';
import { VolunteerContactActions } from './VolunteerContactActions';
import { VolunteerDirectory } from './VolunteerDirectory';
import { VolunteerRemindersMenu, type VolunteerRemindersConfig } from './VolunteerRemindersMenu';
import { VolunteerSchedule } from './VolunteerSchedule';
import { createCalendarSubscriptionToken } from '../ics/icsToken';
import { getSchedulePath } from '../lib/navigationTypes';
import { parsePositiveId } from '../lib/format';
import { readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/access';
import { resolveReminderSettings } from '@lib/reminders/ReminderSettings';
import db, { tUsers } from '@lib/database';

import { kReminderSettingsKeys } from '@lib/reminders/ReminderSettings';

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
export async function VolunteerSchedulePage(props: {
    params: Promise<VolunteerScheduleParams>;
}) {
    const { event: eventSlug, id } = await props.params;

    let volunteerId: number | undefined;
    if (id !== undefined) {
        volunteerId = parsePositiveId(id);
        if (!volunteerId)
            notFound();
    }

    const scheduleContext = await requireScheduleAccess(eventSlug);
    const targetUserId = volunteerId ?? scheduleContext.user.id;
    const isSelf = targetUserId === scheduleContext.user.id;

    const settings = isSelf
        ? await readSettings([
            ...kReminderSettingsKeys,
            'schedule-enable-backup-offers',
            'schedule-enable-calendar-subscription',
            'schedule-enable-open-shifts',
            'schedule-enable-shift-offers',
            'schedule-shift-offer-cutoff-minutes',
        ])
        : undefined;

    const reminderSettings = settings ? resolveReminderSettings(settings) : undefined;
    const backupOffersEnabled = !!settings?.['schedule-enable-backup-offers'];
    const calendarEnabled = !!settings?.['schedule-enable-calendar-subscription'];
    const openShiftsEnabled = !!settings?.['schedule-enable-open-shifts'];

    const [ schedule, scheduleChanges, reminderUserSettings, sessionToken ] = await Promise.all([
        new VolunteerDirectory(scheduleContext).getSchedule(
            targetUserId, isSelf ? { offerSettings: settings } : undefined),
        isSelf
            ? new ScheduleChangeTracker(scheduleContext).getUnseenChanges()
            : Promise.resolve(undefined),
        isSelf && (reminderSettings?.enabledChannels.size ?? 0) > 0
            ? readUserSettings(scheduleContext.user.id, [
                'user-schedule-reminder-channel',
            ])
            : Promise.resolve(undefined),
        isSelf && calendarEnabled
            ? db.selectFrom(tUsers)
                .where(tUsers.userId.equals(scheduleContext.user.id))
                .selectOneColumn(tUsers.sessionToken)
                .executeSelectNoneOrOne()
            : Promise.resolve(null),
    ]);

    if (!schedule)
        notFound();

    const eligibleForOpenShifts = isSelf && !!scheduleContext.eventState &&
        OpenShiftSelector.getEligibleTeamIds(scheduleContext.eventState, scheduleContext.user.id)
            .size > 0;
    const openShiftCount = eligibleForOpenShifts && openShiftsEnabled
        ? new OpenShiftSelector(scheduleContext).countOpenShifts()
        : 0;

    let reminders: VolunteerRemindersConfig | undefined;
    if (isSelf && reminderSettings && reminderSettings.enabledChannels.size > 0) {
        const storedChannel = reminderUserSettings?.['user-schedule-reminder-channel'];
        const channel = storedChannel && reminderSettings.enabledChannels.has(storedChannel)
            ? storedChannel
            : 'off';

        reminders = {
            channel,
            emailEnabled: reminderSettings.emailEnabled,
            hasEmail: !!scheduleContext.user.username,
            hasPhoneNumber: !!schedule.phoneNumber,
            hasScheduledItems: schedule.hasShifts ||
                (reminderSettings.includeFavourites && schedule.hasFavourites),
            hasShifts: schedule.hasShifts,
            includeFavourites: reminderSettings.includeFavourites,
            leadMinutes: reminderSettings.leadMinutes,
            smsEnabled: reminderSettings.smsEnabled,
            whatsappEnabled: reminderSettings.whatsappEnabled,
        };
    }

    const calendarPath = calendarEnabled && sessionToken !== null
        ? `${getSchedulePath(scheduleContext.event.slug, '/ics')}?u=${scheduleContext.user.id}` +
            `&t=${createCalendarSubscriptionToken(
                scheduleContext.event.slug, scheduleContext.user.id, sessionToken)}`
        : undefined;

    const actions = schedule.isSelf && (calendarPath || reminders) ? (
        <>
            { !!calendarPath &&
                <VolunteerCalendarMenu
                    hasShifts={schedule.hasShifts}
                    subscriptionPath={calendarPath} /> }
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
        <Avatar src={schedule.avatar} sx={{ height: 46, width: 46 }}>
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
                backupOffersEnabled={eligibleForOpenShifts && backupOffersEnabled}
                eventSlug={scheduleContext.event.slug}
                openShiftCount={openShiftCount}
                openShiftsEnabled={eligibleForOpenShifts && openShiftsEnabled}
                schedule={schedule}
                scheduleChanges={scheduleChanges} />
        </Page>
    );
}
