// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod/v4';

import { checkRateLimit } from '@lib/RateLimit';
import { createTwilioClient } from '@lib/integrations/twilio';
import { executeServerAction } from '@lib/serverAction';
import { readRcsStaticMessage } from '@lib/reminders/readRcsStaticMessage';
import { readSetting } from '@lib/Settings';

import { kE164PhoneNumberRegex } from '@lib/PhoneNumber';
import { kRcsContentPaths } from '@lib/reminders/readRcsStaticMessage';

const kRcsRateLimit = {
    limit: 10,
    windowSeconds: 15 * 60,
};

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
    return executeServerAction(formData, kVerifyAccessCodeData, async (data, props) => {
        if (!checkRateLimit('rcs-verify-ip', props.ip ?? 'unknown', kRcsRateLimit).allowed)
            return { success: false, error: 'Too many attempts. Please try again later.' };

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
    phoneNumber: z.string().trim()
        .transform(value => value.replace(/\s+/g, ''))
        .pipe(z.string().regex(
            kE164PhoneNumberRegex,
            'Please enter a valid international phone number (e.g. +31612345678).')),
    action: z.enum([ 'opt-in', 'example', 'opt-out' ]),
});

/**
 * Server action that sends an opt-in, example reminder, or opt-out message via Twilio using the
 * corresponding global content entry.
 */
export async function sendRcsVerificationMessage(formData: unknown) {
    return executeServerAction(formData, kSendRcsMessageData, async (data, props) => {
        if (!checkRateLimit('rcs-send-ip', props.ip ?? 'unknown', kRcsRateLimit).allowed)
            return { success: false, error: 'Too many requests. Please try again later.' };

        if (!isValidVerificationCode(data.code))
            return { success: false, error: 'The verification code is invalid.' };

        if (!checkRateLimit('rcs-send-phone', data.phoneNumber, kRcsRateLimit).allowed)
            return { success: false, error: 'Too many requests. Please try again later.' };

        const body = await readRcsStaticMessage(data.action);
        if (!body) {
            const contentPath = kRcsContentPaths[data.action];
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
