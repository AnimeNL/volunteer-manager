// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { SendEmailTask } from '@lib/scheduler/tasks/SendEmailTask';
import { SendSmsTask } from '@lib/scheduler/tasks/SendSmsTask';
import { getTeam } from '@lib/cache';
import { readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import db, { tUsers } from '@lib/database';

/**
 * Message content passed to `VolunteerNotifier.notify()`.
 */
interface VolunteerNotificationMessage {
    /**
     * Markdown body used when delivering the notification by e-mail.
     */
    emailMarkdown: string;

    /**
     * Subject line used when delivering the notification by e-mail.
     */
    emailSubject: string;

    /**
     * Short plain-text body used when delivering the notification by SMS.
     */
    smsMessage: string;
}

/**
 * Delivers transactional schedule notifications to a volunteer using their preferred reminder
 * channel when SMS is enabled and available, falling back to e-mail otherwise. Always enforces
 * dry-run filtering so rehearsals never message unopted volunteers.
 */
export class VolunteerNotifier {
    readonly #senderName: string;

    constructor(senderName = 'AnimeCon Volunteer Manager') {
        this.#senderName = senderName;
    }

    /**
     * Schedules a notification for `targetUserId` via SMS (when preferred, enabled, and a phone
     * number is stored) or e-mail fallback.
     */
    async notify(targetUserId: number, options: VolunteerNotificationMessage): Promise<void> {
        const [ userRow, userSettings, settings ] = await Promise.all([
            db.selectFrom(tUsers)
                .where(tUsers.userId.equals(targetUserId))
                .select({
                    email: tUsers.username,
                    phoneNumber: tUsers.phoneNumber,
                })
                .executeSelectNoneOrOne(),
            readUserSettings(targetUserId, [ 'user-schedule-reminder-channel' ]),
            readSettings([ 'schedule-reminders-channel-sms', 'system-role-account-user-id' ]),
        ]);

        if (!userRow)
            return;

        const sourceUserId = settings['system-role-account-user-id'] ?? 1;
        const phoneNumber = userRow.phoneNumber?.trim();
        const prefersSms = userSettings['user-schedule-reminder-channel'] === 'sms';

        if (prefersSms && !!settings['schedule-reminders-channel-sms'] && phoneNumber) {
            await SendSmsTask.Schedule({
                to: phoneNumber,
                message: options.smsMessage,
                attribution: { sourceUserId, targetUserId },
                enforceDryRun: true,
            });
            return;
        }

        if (userRow.email) {
            await SendEmailTask.Schedule({
                sender: this.#senderName,
                message: {
                    to: userRow.email,
                    subject: options.emailSubject,
                    markdown: options.emailMarkdown,
                },
                attribution: { sourceUserId, targetUserId },
                enforceDryRun: true,
            });
        }
    }

    /**
     * Notifies the original volunteer when a team lead approves or declines their shift offer,
     * shared by both the schedule portal and the admin requests page.
     */
    async notifyShiftOfferDecision(params: {
        approved: boolean;
        eventShortName: string;
        eventSlug: string;
        shiftName: string;
        targetUserId: number;
        teamId: number;
    }): Promise<void> {
        const domain = (await getTeam(params.teamId))?.domain;
        const path = `/schedule/${params.eventSlug}/schedule`;
        const scheduleUrl = domain ? `https://${domain}${path}` : path;

        if (params.approved) {
            await this.notify(params.targetUserId, {
                emailSubject: `${params.eventShortName}: Shift offer approved`,
                emailMarkdown:
                    `Your offer for **${params.shiftName}** has been approved and is now open ` +
                    'for teammates to claim. You’re still scheduled for this shift until someone ' +
                    `claims it.\n\n[Open your schedule](${scheduleUrl})`,
                smsMessage:
                    `${params.eventShortName}: Your ${params.shiftName} shift offer was approved ` +
                    'and is now open for cover.',
            });
            return;
        }

        await this.notify(params.targetUserId, {
            emailSubject: `${params.eventShortName}: Shift offer declined`,
            emailMarkdown:
                `Your offer for **${params.shiftName}** was declined by a team lead, so the ` +
                `shift remains on your schedule.\n\n[Open your schedule](${scheduleUrl})`,
            smsMessage:
                `${params.eventShortName}: Your ${params.shiftName} shift offer was declined ` +
                'and remains on your schedule.',
        });
    }
}
