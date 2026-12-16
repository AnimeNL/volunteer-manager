// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { executeServerAction } from '@lib/serverAction';
import { requireScheduleAccess } from '../lib/access';
import db, { tFeedback } from '@lib/database';

/**
 * Minimum and maximum number of characters allowed for a feedback submission.
 */
const kMinimumFeedbackLength = 8;
const kMaximumFeedbackLength = 10 * 1024;

/**
 * Zod schema describing the data required when submitting volunteer feedback.
 */
const kSubmitFeedbackData = z.object({
    /**
     * Unique slug of the event from which the feedback is being submitted.
     */
    event: z.string().nonempty(),

    /**
     * Feedback message provided by the signed-in volunteer.
     */
    feedback: z.string().trim()
        .min(
            kMinimumFeedbackLength,
            `Feedback must have at least ${kMinimumFeedbackLength} characters.`)
        .max(
            kMaximumFeedbackLength,
            `Feedback cannot exceed ${kMaximumFeedbackLength} characters.`),
});

/**
 * Server Action through which volunteers can submit feedback for the organisation team.
 */
export async function submitFeedback(formData: unknown) {
    return executeServerAction(formData, kSubmitFeedbackData, async (data, props) => {
        const { user } = await requireScheduleAccess(props.authenticationContext, data.event);

        const feedbackId = await db.insertInto(tFeedback)
            .values({
                userId: user.id,
                feedbackDate: db.currentZonedDateTime(),
                feedbackText: data.feedback,
            })
            .returningLastInsertedId()
            .executeInsert();

        LogBuilder.for('SubmitFeedback')
            .withInitiatorUser(user)
            .withSeverity('Warning')
            .record({
                id: feedbackId,
            });

        return {
            feedbackId,
            success: true,
        };
    });
}
