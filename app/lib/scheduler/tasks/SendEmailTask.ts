// Copyright 2023 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import { TaskWithParams } from '../Task';
import { createSmtpClient } from '@lib/integrations/smtp';
import { executeTaskNow, scheduleTask } from '@lib/scheduler';
import { readSetting } from '@lib/Settings';
import { shouldSkipTaskForDryRun } from '@lib/DryRun';

/**
 * Parameter scheme applying to the `SendEmailTask`.
 */
const kSendEmailTaskParamScheme = z.object({
    /**
     * Unique e-mail account ID that should be used for sending this message.
     * @default The Volunteer Manager's default e-mail address
     */
    accountId: z.number().optional(),

    /**
     * Name of the message's sender.
     */
    sender: z.string(),

    /**
     * Contents of the message.
     */
    message: z.object({
        /**
         * The e-mail address to which the message should be send.
         */
        to: z.string().email(),

        /**
         * Subject of the message.
         */
        subject: z.string(),

        /**
         * Markdown content from which the message's content will be derived.
         */
        markdown: z.string(),
    }),

    /**
     * All e-mail messages distributed by the Volunteer Manager will be strictly attributed.
     */
    attribution: z.object({
        /**
         * When known, the communication ID this message should be associated with.
         */
        communicationId: z.number().optional(),

        /**
         * User Id of the user who initiated sending this message.
         */
        sourceUserId: z.number(),

        /**
         * User Id of the user who will receive this message.
         */
        targetUserId: z.number().optional(),
    }),

    /**
     * When set, delivery is restricted to dry-run participants while dry-run mode is active.
     */
    enforceDryRun: z.boolean().optional(),
});

/**
 * Type definition of the parameter scheme, to be used by TypeScript.
 */
type TaskParams = z.infer<typeof kSendEmailTaskParamScheme>;

/**
 * A task that actually sends e-mail. We use the
 */
export class SendEmailTask extends TaskWithParams<TaskParams> {
    /**
     * Helper function to immediately send an e-mail and await completion, while still recording
     * full scheduler logging and instrumentation. Returns whether the e-mail was sent.
     */
    static async ExecuteNow(request: TaskParams): Promise<boolean> {
        return executeTaskNow<TaskParams>({
            taskName: 'SendEmailTask',
            params: request,
        });
    }

    /**
     * Helper function to schedule sending an e-mail. The message will be composed and sent beyond
     * the scope of the request during which this task is being scheduled. Returns the task Id.
     */
    static async Schedule(request: TaskParams, delayMs?: number): Promise<number> {
        return scheduleTask<TaskParams>({
            taskName: 'SendEmailTask',
            params: request,
            delayMs: delayMs ?? 0,
        });
    }

    override validate(params: unknown): TaskParams | never {
        return kSendEmailTaskParamScheme.parse(params);
    }

    override async execute(params: TaskParams): Promise<boolean> {
        if (params.enforceDryRun && await shouldSkipTaskForDryRun({
            channel: 'e-mail',
            recipient: params.message.to,
            targetUserId: params.attribution.targetUserId,
        }, this.log)) {
            return true;
        }

        if (!params.accountId)
            params.accountId = await readSetting('integration-email-default-account-id') ?? 1;

        const client = await createSmtpClient(params.accountId);
        const message = await client.createMessage()
            .setTo(params.message.to)
            .setSubject(params.message.subject)
            .asyncSetMarkdown(params.message.markdown);

        const result = await client.sendMessage({
            sender: params.sender,
            message,
            communicationId: params.attribution.communicationId,
            sourceUser: params.attribution.sourceUserId,
            targetUser: params.attribution.targetUserId,
        });

        return !!result.messageId;
    }
}
