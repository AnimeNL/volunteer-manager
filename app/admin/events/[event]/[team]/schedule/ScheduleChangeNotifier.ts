// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { LogBuilder } from '@lib/log';
import { SendEmailTask } from '@lib/scheduler/tasks/SendEmailTask';
import { SendSmsTask } from '@lib/scheduler/tasks/SendSmsTask';
import { SendWhatsappTask } from '@lib/scheduler/tasks/SendWhatsappTask';
import { createGlobalScope } from '@app/admin/system/content/ContentScope';
import { readSetting } from '@lib/Settings';
import db, { tContent, tUsers, tUsersEvents } from '@lib/database';

/**
 * Content path in global `tContent` storing the Twilio Content SID for automated WhatsApp
 * schedule-change notifications.
 */
const kWhatsappScheduleChangeTemplatePath = 'subscription/reminder/whatsapp-schedule-change';

/**
 * Delivery channels supported when notifying a volunteer of schedule changes.
 */
export type ScheduleNotificationChannel = 'email' | 'sms' | 'whatsapp' | 'whatsapp-manual';

/**
 * Result returned after attempting to notify a volunteer of schedule changes.
 */
export interface ScheduleNotificationResult {
    success: boolean;
    error?: string;
    deliveredChannel?: ScheduleNotificationChannel;
    fallbackToManualWhatsApp?: boolean;
    whatsAppLink?: string;
}

/**
 * Dispatches volunteer schedule-change notifications across automated (Email, SMS, WhatsApp) and
 * manual (Email, WhatsApp `wa.me`) channels, updates the `schedule_notified` watermark, and
 * records an audit log entry.
 */
export class ScheduleChangeNotifier {
    #event: { id: number; shortName: string };
    #team: { id: number; title: string };
    #initiatorUserId: number;

    constructor(params: {
        event: { id: number; shortName: string };
        team: { id: number; title: string };
        initiatorUserId: number;
    }) {
        this.#event = params.event;
        this.#team = params.team;
        this.#initiatorUserId = params.initiatorUserId;
    }

    /**
     * Dispatches a schedule-change notification to `recipientId` over `channel`, advances their
     * `scheduleNotified` watermark, and records a `NotifyScheduleChanges` audit log entry.
     */
    async notify(params: {
        recipientId: number;
        channel: ScheduleNotificationChannel;
        subject?: string;
        message: string;
        templateSummary?: string;
    }): Promise<ScheduleNotificationResult> {
        const recipient = await db.selectFrom(tUsers)
            .where(tUsers.userId.equals(params.recipientId))
            .select({
                userId: tUsers.userId,
                shortName: tUsers.displayName.valueWhenNull(tUsers.firstName),
                emailAddress: tUsers.username,
                phoneNumber: tUsers.phoneNumber,
            })
            .executeSelectNoneOrOne();

        if (!recipient)
            return { success: false, error: 'The selected volunteer could not be found.' };

        const result = await this.#dispatch(recipient, params);
        if (!result.success || !result.deliveredChannel)
            return result;

        await db.update(tUsersEvents)
            .set({
                scheduleNotified: db.currentZonedDateTime(),
            })
            .where(tUsersEvents.userId.equals(recipient.userId)
                .and(tUsersEvents.eventId.equals(this.#event.id))
                .and(tUsersEvents.teamId.equals(this.#team.id)))
            .executeUpdate();

        LogBuilder.for('NotifyScheduleChanges')
            .withInitiatorUser(this.#initiatorUserId)
            .withAffectedUser(recipient.userId)
            .record({
                channel: result.deliveredChannel,
                event: this.#event.shortName,
                team: this.#team.title,
            });

        return result;
    }

    async #dispatch(
        recipient: {
            userId: number;
            shortName: string;
            emailAddress?: string;
            phoneNumber?: string;
        },
        params: {
            channel: ScheduleNotificationChannel;
            subject?: string;
            message: string;
            templateSummary?: string;
        },
    ): Promise<ScheduleNotificationResult> {
        const attribution = {
            sourceUserId: this.#initiatorUserId,
            targetUserId: recipient.userId,
        };

        if (params.channel === 'email') {
            if (!recipient.emailAddress)
                return { success: false, error: 'We do not have their e-mail address on file.' };

            const subject = params.subject?.trim();
            if (!subject)
                return { success: false, error: 'Subject is required when sending an e-mail.' };

            await SendEmailTask.Schedule({
                sender: this.#event.shortName,
                message: {
                    to: recipient.emailAddress,
                    subject,
                    markdown: params.message,
                },
                attribution,
                enforceDryRun: true,
            });

            return { success: true, deliveredChannel: 'email' };
        }

        if (!recipient.phoneNumber)
            return { success: false, error: 'We do not have their phone number on file.' };

        if (params.channel === 'sms') {
            await SendSmsTask.Schedule({
                to: recipient.phoneNumber,
                message: params.message,
                attribution,
                enforceDryRun: true,
            });

            return { success: true, deliveredChannel: 'sms' };
        }

        if (params.channel === 'whatsapp') {
            const contentSid = await this.#loadWhatsappTemplateSid();
            if (contentSid) {
                const systemUserId = await readSetting('system-role-account-user-id');
                const summary = (params.templateSummary ?? params.message)
                    .replaceAll(/\s+/g, ' ')
                    .trim();

                await SendWhatsappTask.Schedule({
                    to: recipient.phoneNumber,
                    contentSid,
                    contentVariables: {
                        '1': recipient.shortName,
                        '2': this.#team.title,
                        '3': summary,
                    },
                    attribution: {
                        sourceUserId: systemUserId ?? this.#initiatorUserId,
                        targetUserId: recipient.userId,
                    },
                    enforceDryRun: true,
                });

                return { success: true, deliveredChannel: 'whatsapp' };
            }

            return {
                success: true,
                deliveredChannel: 'whatsapp-manual',
                fallbackToManualWhatsApp: true,
                whatsAppLink: this.#buildWhatsAppLink(recipient.phoneNumber, params.message),
            };
        }

        return {
            success: true,
            deliveredChannel: 'whatsapp-manual',
            whatsAppLink: this.#buildWhatsAppLink(recipient.phoneNumber, params.message),
        };
    }

    async #loadWhatsappTemplateSid(): Promise<string | undefined> {
        const scope = createGlobalScope();
        const content = await db.selectFrom(tContent)
            .where(tContent.eventId.equals(scope.eventId)
                .and(tContent.teamId.equals(scope.teamId))
                .and(tContent.contentType.equals(scope.type))
                .and(tContent.contentPath.equals(kWhatsappScheduleChangeTemplatePath)))
            .selectOneColumn(tContent.content)
            .executeSelectNoneOrOne();

        const trimmed = content?.trim();
        return trimmed ? trimmed : undefined;
    }

    #buildWhatsAppLink(phoneNumber: string, message: string): string {
        const params = new URLSearchParams();
        params.set('text', message);

        return `https://wa.me/${phoneNumber.replace(/^\+/, '')}?${params.toString()}`;
    }
}
