// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Driver, type Message, type Recipient } from '../Driver';
import { SendEmailTask } from '@lib/scheduler/tasks/SendEmailTask';
import { SendSmsTask } from '@lib/scheduler/tasks/SendSmsTask';
import { SendWhatsappTask } from '@lib/scheduler/tasks/SendWhatsappTask';

/**
 * Information that must be provided when publishing a shift offer notification.
 */
export interface ShiftOfferMessage extends Message {
    /**
     * User ID of the volunteer who offered their shift.
     */
    userId: number;

    /**
     * Full name of the volunteer who offered their shift.
     */
    name: string;

    /**
     * Short name of the event for which the shift is scheduled.
     */
    event: string;

    /**
     * URL-safe slug of the event for which the shift is scheduled.
     */
    eventSlug: string;

    /**
     * Name of the shift that was offered.
     */
    shift: string;

    /**
     * URL-safe slug of the team owning the shift.
     */
    teamSlug: string;

    /**
     * Title of the team owning the shift (e.g. "Steward Team").
     */
    teamTitle: string;

    /**
     * Formatted date and time range of the offered shift.
     */
    time: string;
}

/**
 * Driver that deals with subscriptions that have the `ShiftOffer` type.
 */
export class ShiftOfferDriver extends Driver<ShiftOfferMessage> {
    override async publishEmail(
        publicationId: number, recipient: Recipient, message: ShiftOfferMessage)
    {
        const template = this.getPopulatedTemplate('email', recipient, message);
        if (!template || !recipient.emailAddress)
            return false;  // not enough information to publish this message

        await SendEmailTask.Schedule({
            sender: `AnimeCon ${message.teamTitle}`,
            message: {
                to: recipient.emailAddress,
                subject: template.subject,
                markdown: template.body,
            },
            attribution: {
                sourceUserId: message.userId,
                targetUserId: recipient.userId,
            },
            enforceDryRun: true,
        });

        return true;
    }

    override async publishSms(
        publicationId: number, recipient: Recipient, message: ShiftOfferMessage)
    {
        const template = this.getPopulatedTemplate('sms', recipient, message);
        if (!template || !recipient.phoneNumber)
            return false;  // not enough information to publish this message

        await SendSmsTask.Schedule({
            to: recipient.phoneNumber,
            message: template.body,
            attribution: {
                sourceUserId: message.userId,
                targetUserId: recipient.userId,
            },
            enforceDryRun: true,
        });

        return true;
    }

    override async publishWhatsapp(
        publicationId: number, recipient: Recipient, message: ShiftOfferMessage)
    {
        const template = this.getPopulatedTemplate('whatsapp', recipient, message);
        if (!template || !recipient.phoneNumber)
            return false;  // not enough information to publish this message

        await SendWhatsappTask.Schedule({
            to: recipient.phoneNumber,
            contentSid: template.body,
            contentVariables: {
                '1': message.name,
                '2': message.shift,
                '3': `${message.eventSlug}/${message.teamSlug}/schedule/requests`,
            },
            attribution: {
                sourceUserId: message.userId,
                targetUserId: recipient.userId,
            },
            enforceDryRun: true,
        });

        return true;
    }
}
