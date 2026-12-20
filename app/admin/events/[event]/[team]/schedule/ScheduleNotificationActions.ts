// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { ScheduleChangeDiffer } from './ScheduleChangeDiffer';
import { ScheduleChangeNotifier, type ScheduleNotificationChannel }
    from './ScheduleChangeNotifier';
import { executeServerAction } from '@lib/serverAction';
import { loadScheduleChangeInputs } from './fn/loadScheduleChangeInputs';
import { loadVolunteerReminderChannels } from '@lib/reminders/loadVolunteerReminderChannels';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tUsers, tUsersEvents } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

const kGetVolunteerScheduleChangesData = z.object({
    userId: z.number().int().positive(),
});

/**
 * Server Action that returns the volunteer's notification channel, mute state, and net shift
 * changes since their effective watermark (`max(scheduleNotified, eventStartMidnight)`).
 */
export async function getVolunteerScheduleChanges(
    eventSlug: string,
    teamSlug: string,
    userId: number,
) {
    return executeServerAction(
        { userId }, kGetVolunteerScheduleChangesData, async (data, props) =>
    {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        const volunteer = await db.selectFrom(tUsersEvents)
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tUsersEvents.userId))
            .where(tUsersEvents.userId.equals(data.userId)
                .and(tUsersEvents.eventId.equals(event.id))
                .and(tUsersEvents.teamId.equals(team.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .select({
                id: tUsers.userId,
                name: tUsers.name,
                firstName: tUsers.displayName.valueWhenNull(tUsers.firstName),
                emailAddress: tUsers.username,
                phoneNumber: tUsers.phoneNumber,
                scheduleNotified: tUsersEvents.scheduleNotified,
                scheduleNotificationsMuted: tUsersEvents.scheduleNotificationsMuted,
            })
            .executeSelectNoneOrOne();

        if (!volunteer)
            return { success: false, error: 'Volunteer not found in this team.' };

        const differ = new ScheduleChangeDiffer(event.startTime, event.timeZone);
        const watermark = differ.getEffectiveWatermark(volunteer.scheduleNotified);

        const [ reminderChannels, inputs ] = await Promise.all([
            loadVolunteerReminderChannels([ volunteer.id ]),
            loadScheduleChangeInputs(event.id, watermark),
        ]);

        const changes = differ.computeVolunteerChanges(
            volunteer.id, watermark, inputs.logs, inputs.currentByScheduleId);

        const formatParams = {
            firstName: volunteer.firstName,
            teamTitle: team.title,
            changes,
        };

        return {
            success: true,
            volunteer: {
                id: volunteer.id,
                name: volunteer.name,
                firstName: volunteer.firstName,
                hasEmail: !!volunteer.emailAddress,
                hasPhone: !!volunteer.phoneNumber,
                reminderChannel: reminderChannels.get(volunteer.id),
                muted: !!volunteer.scheduleNotificationsMuted,
                lastNotified: volunteer.scheduleNotified?.toString(),
            },
            changes: changes.map(change => ({
                scheduleId: change.scheduleId,
                kind: change.kind,
                shiftName: change.shiftName,
                summary: change.summary,
                shortSummary: change.shortSummary,
            })),
            defaults: {
                email: differ.formatDefaultMessage('email', formatParams),
                sms: differ.formatDefaultMessage('sms', formatParams),
                whatsapp: differ.formatDefaultMessage('whatsapp', formatParams),
                whatsappTemplate: differ.formatDefaultMessage('whatsapp-template', formatParams),
            },
        };
    });
}

const kNotifyVolunteerScheduleChangesData = z.object({
    userId: z.number().int().positive(),
    channel: z.enum([ 'email', 'sms', 'whatsapp', 'whatsapp-manual' ]),
    subject: z.string().optional(),
    message: z.string().trim().min(1),
    templateSummary: z.string().optional(),
});

/**
 * Server Action that dispatches a schedule-change notification to a volunteer and advances their
 * `schedule_notified` watermark.
 */
export async function notifyVolunteerScheduleChanges(
    eventSlug: string,
    teamSlug: string,
    payload: unknown,
) {
    return executeServerAction(
        payload, kNotifyVolunteerScheduleChangesData, async (data, props) =>
    {
        const { event, team, user } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        const reminderChannels = await loadVolunteerReminderChannels([ data.userId ]);
        const optedInChannel = reminderChannels.get(data.userId);
        const channel: ScheduleNotificationChannel = optedInChannel ?? data.channel;

        const notifier = new ScheduleChangeNotifier({
            event: { id: event.id, shortName: event.shortName },
            team: { id: team.id, title: team.title },
            initiatorUserId: user.id,
        });

        return notifier.notify({
            recipientId: data.userId,
            channel,
            subject: data.subject,
            message: data.message,
            templateSummary: data.templateSummary,
        });
    });
}

const kUpdateVolunteerNotificationStateData = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('dismiss'),
        userId: z.number().int().positive(),
    }),
    z.object({
        action: z.literal('mute'),
        userId: z.number().int().positive(),
        muted: z.boolean(),
    }),
    z.object({
        action: z.literal('mark-all-aware'),
    }),
]);

/**
 * Server Action that updates notification watermarks or per-volunteer mute state (`dismiss`,
 * `mute`, or `mark-all-aware`).
 */
export async function updateVolunteerNotificationState(
    eventSlug: string,
    teamSlug: string,
    payload: unknown,
) {
    return executeServerAction(
        payload, kUpdateVolunteerNotificationStateData, async (data, props) =>
    {
        const { event, team } = await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, eventSlug, teamSlug, {
                permission: 'volunteers.schedules',
                operation: 'update',
            });

        if (data.action === 'dismiss') {
            await db.update(tUsersEvents)
                .set({ scheduleNotified: db.currentZonedDateTime() })
                .where(tUsersEvents.userId.equals(data.userId)
                    .and(tUsersEvents.eventId.equals(event.id))
                    .and(tUsersEvents.teamId.equals(team.id)))
                .executeUpdate();
        } else if (data.action === 'mute') {
            await db.update(tUsersEvents)
                .set({ scheduleNotificationsMuted: data.muted })
                .where(tUsersEvents.userId.equals(data.userId)
                    .and(tUsersEvents.eventId.equals(event.id))
                    .and(tUsersEvents.teamId.equals(team.id)))
                .executeUpdate();
        } else {
            await db.update(tUsersEvents)
                .set({ scheduleNotified: db.currentZonedDateTime() })
                .where(tUsersEvents.eventId.equals(event.id)
                    .and(tUsersEvents.teamId.equals(team.id))
                    .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
                .executeUpdate();
        }

        return { success: true };
    });
}
