// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod/v4';

import { createTwilioClient } from '@lib/integrations/twilio';
import { executeServerAction } from '@lib/serverAction';
import { getStaticContent } from '@lib/Content';
import { readSetting } from '@lib/Settings';

/**
 * Content paths in global `tContent` corresponding to each RCS verification action.
 */
const kRcsContentPaths = {
    'opt-in': [ 'communication', 'rcs', 'opt-in' ],
    'example': [ 'communication', 'rcs', 'example' ],
    'opt-out': [ 'communication', 'rcs', 'opt-out' ],
} as const;

/**
 * Verifies the provided `code` against the configured `APP_RCS_VERIFICATION_CODE` environment
 * variable using a constant-time comparison.
 */
function isValidVerificationCode(code: string): boolean {
    const expected = process.env.APP_RCS_VERIFICATION_CODE;
    if (!expected)
        return false;

    const providedBuffer = Buffer.from(code, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');

    if (providedBuffer.length !== expectedBuffer.length)
        return false;

    return timingSafeEqual(providedBuffer, expectedBuffer);
}

/**
 * Zod type describing the input required to confirm access to the RCS verification tool.
 */
const kVerifyAccessCodeData = z.object({
    code: z.string().trim().min(1, 'Please enter the verification code.'),
});

/**
 * Server action that verifies the carrier demo verification code before allowing access to the
 * RCS opt-in and messaging workflow.
 */
export async function verifyAccessCode(formData: unknown) {
    return executeServerAction(formData, kVerifyAccessCodeData, async (data) => {
        if (!isValidVerificationCode(data.code))
            return { success: false, error: 'The verification code is invalid.' };

        return { success: true };
    }, /* allowVisitors= */ true);
}

/**
 * Zod type describing the input required to dispatch an RCS verification message.
 */
const kSendRcsMessageData = z.object({
    code: z.string().trim().min(1),
    phoneNumber: z.string().trim().regex(
        /^[+]{1}(?:[0-9]\s?){6,15}[0-9]{1}$/,
        'Please enter a valid international phone number (e.g. +31612345678).'),
    action: z.enum([ 'opt-in', 'example', 'opt-out' ]),
});

/**
 * Server action that sends an opt-in, example reminder, or opt-out message via Twilio using the
 * corresponding global content entry.
 */
export async function sendRcsVerificationMessage(formData: unknown) {
    return executeServerAction(formData, kSendRcsMessageData, async (data, props) => {
        if (!isValidVerificationCode(data.code))
            return { success: false, error: 'The verification code is invalid.' };

        const contentPath = kRcsContentPaths[data.action];
        const content = await getStaticContent([ ...contentPath ], { disableJsx: true });

        const body = content?.markdown.trim();
        if (!body) {
            return {
                success: false,
                error: `The "${contentPath.join('/')}" message template is not configured.`,
            };
        }

        const systemRoleAccountUserId = (await readSetting('system-role-account-user-id')) ?? 1;
        const attributionUserId = props.user?.id ?? systemRoleAccountUserId;

        const client = await createTwilioClient();
        await client.sendSmsMessage(attributionUserId, {
            to: data.phoneNumber,
            body,
            attribution: {
                senderUserId: attributionUserId,
            },
        });

        return { success: true };
    }, /* allowVisitors= */ true);
}
