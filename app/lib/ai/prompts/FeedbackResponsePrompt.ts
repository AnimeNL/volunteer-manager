// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Language } from '../Language';
import { type AuthorContextParameters, kAuthorContextExampleParameters } from './context/AuthorContextParameters';
import { type FeedbackContextParameters, kFeedbackContextExampleParameters } from './context/FeedbackContextParameters';
import { Prompt } from '../Prompt';
import { type RecipientContextParameters, kRecipientContextExampleParameters } from './context/RecipientContextParameters';

/**
 * Parameters accepted by this prompt.
 */
type FeedbackResponsePromptParameters =
    AuthorContextParameters & FeedbackContextParameters & RecipientContextParameters;

/**
 * This prompt generates an e-mail message responding to feedback submitted by a volunteer.
 */
export class FeedbackResponsePrompt extends Prompt<FeedbackResponsePromptParameters> {
    override get metadata() {
        return {
            id: 'feedback-response',
            type: 'Communication',
            label: 'Feedback response',
            regarding: 'their feedback',
            description:
                'Message to follow up with a volunteer regarding feedback they submitted.',
            settings: {
                prompt: 'ai-communication-type-feedback-response',
                systemPrompt: 'ai-communication-type-feedback-response-system',
            },
        } as const;
    }

    override get exampleParameters() {
        return {
            author: kAuthorContextExampleParameters,
            feedback: kFeedbackContextExampleParameters,
            recipient: kRecipientContextExampleParameters,
        };
    }

    override getSubject(params: FeedbackResponsePromptParameters, language: Language) {
        switch (language) {
            case 'Dutch':
                return 'Reactie op jouw feedback';

            case 'English':
                return 'Response to your feedback';
        }
    }
}
