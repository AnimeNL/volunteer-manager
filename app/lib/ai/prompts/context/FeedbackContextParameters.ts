// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DBConnection } from '@lib/database/Connection';
import { tFeedback } from '@lib/database';

/**
 * Parameters relaying context about a piece of volunteer feedback and our response to it.
 */
export type FeedbackContextParameters<FieldName extends string = 'feedback'> = {
    [K in FieldName]: {
        input: string;
        response: string;
        responseText: string;
    };
};

/**
 * Example parameters that convey information about a piece of volunteer feedback.
 */
export const kFeedbackContextExampleParameters: FeedbackContextParameters['feedback'] = {
    input: 'The volunteer lounge was great, though having more vegetarian snacks late at night ' +
        'would be really appreciated next year.',
    response: 'Resolved',
    responseText: 'We have updated our catering order for next year to include a wider selection ' +
        'of vegetarian snacks during the evening and night shifts.',
};

/**
 * Queries the feedback context for the given `feedbackId`. Will throw an exception when the given
 * `feedbackId` does not exist or does not have a recorded response yet.
 */
export async function queryFeedbackContext(db: DBConnection, feedbackId: number)
    : Promise<FeedbackContextParameters['feedback']>
{
    const feedback = await db.selectFrom(tFeedback)
        .where(tFeedback.feedbackId.equals(feedbackId))
            .and(tFeedback.feedbackResponse.isNotNull())
            .and(tFeedback.feedbackResponseText.isNotNull())
        .select({
            input: tFeedback.feedbackText,
            response: tFeedback.feedbackResponse,
            responseText: tFeedback.feedbackResponseText,
        })
        .executeSelectOne();

    return {
        input: feedback.input,
        response: feedback.response!,
        responseText: feedback.responseText!,
    };
}
