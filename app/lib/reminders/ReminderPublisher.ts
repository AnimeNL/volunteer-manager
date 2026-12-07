// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SendEmailTask } from '@lib/scheduler/tasks/SendEmailTask';
import { SendSmsTask } from '@lib/scheduler/tasks/SendSmsTask';
import { SendWhatsappTask } from '@lib/scheduler/tasks/SendWhatsappTask';
import { createGlobalScope } from '@app/admin/system/content/ContentScope';
import { readSetting } from '@lib/Settings';
import db, { tContent } from '@lib/database';

/**
 * Channel supported for schedule reminders.
 */
export type ReminderDeliveryChannel = 'email' | 'sms' | 'whatsapp';

/**
 * Recipient metadata required to dispatch a schedule reminder.
 */
export interface ReminderRecipient {
    userId: number;
    shortName: string;
    emailAddress?: string;
    phoneNumber?: string;
}

/**
 * Context describing the upcoming shift or favourited event being reminded.
 */
export interface ReminderPayload {
    event: string;
    eventSlug: string;
    kind: 'shift' | 'favourited event';
    location?: string;
    startTime: string;
    title: string;
}

interface ReminderTemplate {
    subject: string;
    body: string;
}

/**
 * Path prefix in global `tContent` where optional reminder template overrides may be stored.
 */
const kReminderTemplatePrefix = 'subscription/reminder/';

type TextReminderChannel = 'email' | 'sms';

/**
 * Default reminder templates used when no custom `subscription/reminder/*` content entries have
 * been configured in `tContent`.
 */
const kDefaultReminderTemplates: Record<TextReminderChannel, ReminderTemplate> = {
    email: {
        subject: 'Reminder: {message.title} starts at {message.startTime}',
        body: [
            'Hi {recipient.shortName},',
            '',
            'Your upcoming {message.kind}, **{message.title}**, starts at **{message.startTime}**' +
                '{message.locationSuffix}.',
            '',
            '[Open your schedule]({message.url})',
        ].join('\n'),
    },
    sms: {
        subject: '',
        body: '{message.event}: {message.title} ({message.kind}) starts at {message.startTime}' +
            '{message.locationSuffix}.',
    },
};

/**
 * Loads optional template overrides from global `tContent` and dispatches individual Email, SMS,
 * or WhatsApp reminder tasks through the scheduler.
 */
export class ReminderPublisher {
    #domain: string;
    #sourceUserId: number = 1;
    #templates = new Map<TextReminderChannel, ReminderTemplate>([
        [ 'email', kDefaultReminderTemplates.email ],
        [ 'sms', kDefaultReminderTemplates.sms ],
    ]);
    #whatsappTemplates = new Map<ReminderPayload['kind'], string>();

    constructor(domain: string) {
        this.#domain = domain;
    }

    /**
     * Loads any custom templates from `tContent` and resolves the system role account ID used for
     * message attribution.
     */
    async initialise(): Promise<void> {
        const scope = createGlobalScope();

        const [ content, systemRoleAccountUserId ] = await Promise.all([
            db.selectFrom(tContent)
                .where(tContent.eventId.equals(scope.eventId))
                    .and(tContent.teamId.equals(scope.teamId))
                    .and(tContent.contentType.equals(scope.type))
                    .and(tContent.contentPath.startsWith(kReminderTemplatePrefix))
                .select({
                    channel: tContent.contentPath.substrToEnd(kReminderTemplatePrefix.length),
                    subject: tContent.contentTitle,
                    body: tContent.content,
                })
                .executeSelectMany(),
            readSetting('system-role-account-user-id'),
        ]);

        if (systemRoleAccountUserId !== undefined)
            this.#sourceUserId = systemRoleAccountUserId;

        for (const { channel, subject, body } of content) {
            if (channel === 'email' || channel === 'sms') {
                this.#templates.set(channel, { subject, body });
            } else if (channel === 'whatsapp-shift' && body.trim()) {
                this.#whatsappTemplates.set('shift', body.trim());
            } else if (channel === 'whatsapp-favourite' && body.trim()) {
                this.#whatsappTemplates.set('favourited event', body.trim());
            }
        }
    }

    /**
     * Renders and schedules a reminder for `recipient` on `channel`. Returns `true` if a delivery
     * task was scheduled, or `false` if the recipient lacks the required contact address or
     * WhatsApp template SID.
     */
    async publish(
        channel: ReminderDeliveryChannel,
        recipient: ReminderRecipient,
        payload: ReminderPayload): Promise<boolean>
    {
        if (channel === 'whatsapp') {
            const contentSid = this.#whatsappTemplates.get(payload.kind);
            if (!contentSid || !recipient.phoneNumber)
                return false;

            const startTimeAndLocation = payload.location
                ? `${payload.startTime} at ${payload.location}`
                : payload.startTime;

            await SendWhatsappTask.Schedule({
                to: recipient.phoneNumber,
                contentSid,
                contentVariables: {
                    '1': payload.title,
                    '2': startTimeAndLocation,
                },
                attribution: {
                    sourceUserId: this.#sourceUserId,
                    targetUserId: recipient.userId,
                },
            });

            return true;
        }

        const populated = this.populateTemplate(channel, recipient, payload);

        if (channel === 'email') {
            if (!recipient.emailAddress)
                return false;

            await SendEmailTask.Schedule({
                sender: payload.event,
                message: {
                    to: recipient.emailAddress,
                    subject: populated.subject,
                    markdown: populated.body,
                },
                attribution: {
                    sourceUserId: this.#sourceUserId,
                    targetUserId: recipient.userId,
                },
            });

            return true;
        }

        if (!recipient.phoneNumber)
            return false;

        await SendSmsTask.Schedule({
            to: recipient.phoneNumber,
            message: populated.body,
            attribution: {
                sourceUserId: this.#sourceUserId,
                targetUserId: recipient.userId,
            },
        });

        return true;
    }

    private populateTemplate(
        channel: TextReminderChannel,
        recipient: ReminderRecipient,
        payload: ReminderPayload): ReminderTemplate
    {
        const template = this.#templates.get(channel)!;
        const locationSuffix = payload.location ? ` in ${payload.location}` : '';
        const url = `https://${this.#domain}/schedule2/${payload.eventSlug}/schedule`;

        const substitutions: Record<string, string> = {
            environment: this.#domain,
            'message.event': payload.event,
            'message.kind': payload.kind,
            'message.location': payload.location ?? '',
            'message.locationSuffix': locationSuffix,
            'message.startTime': payload.startTime,
            'message.title': payload.title,
            'message.url': url,
            'recipient.shortName': recipient.shortName,
        };

        let subject = template.subject.replace(/\\\{([a-z0-9_.]+)\}/gi, '{$1}');
        let body = template.body.replace(/\\\{([a-z0-9_.]+)\}/gi, '{$1}');

        for (const [ key, value ] of Object.entries(substitutions)) {
            subject = subject.replaceAll(`{${key}}`, value);
            body = body.replaceAll(`{${key}}`, value);
        }

        return { subject, body };
    }
}
