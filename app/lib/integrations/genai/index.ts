// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import { type ClientSettings, Client } from './Client';
import { readSecrets } from '@lib/Secrets';
import { readSettings } from '@lib/Settings';

export type { GeminiApi, ModelTextResponse, TextGenerationComplexity,
    TextGenerationThinkingLevel } from './Client';

/**
 * Gets an instance of the Google Gen AI client. The |settings| may optionally contain one more of
 * the accepted settings, where all other settings will be read from the database.
 */
export async function createAiClient(partialSettings?: Partial<ClientSettings>) {
    const [ settings, secrets ] = await Promise.all([
        readSettings([
            'ai-setting-decision-model',
            'ai-setting-gemini-api',
            'ai-setting-image-model',
            'ai-setting-temperature',
            'ai-setting-text-model-high',
            'ai-setting-text-model-low',
            'ai-setting-text-model-medium',
            'ai-setting-thinking-level',
            'ai-setting-top-p',
            'integration-google-location',
            'integration-google-project-id',
        ]),
        readSecrets([
            'ai-setting-gemini-api-key',
            'integration-google-credentials',
        ]),
    ]);

    const configuration = { ...settings, ...secrets };
    for (const [ key, value ] of Object.entries(configuration)) {
        if (value !== undefined)
            continue;

        throw new Error(`Unable to instantiate the Gen AI SDK client, missing setting ${key}`);
    }

    return new Client({
        api: configuration['ai-setting-gemini-api']!,
        apiKey: configuration['ai-setting-gemini-api-key']!,
        googleCloud: {
            credentials: configuration['integration-google-credentials']!,
            location: configuration['integration-google-location'],
            project: configuration['integration-google-project-id']!,
        },
        models: {
            decision: configuration['ai-setting-decision-model']!,
            image: configuration['ai-setting-image-model']!,
            text: {
                low: configuration['ai-setting-text-model-low']!,
                medium: configuration['ai-setting-text-model-medium']!,
                high: configuration['ai-setting-text-model-high']!,
            },
        },
        quality: {
            temperature: configuration['ai-setting-temperature'],
            topP: configuration['ai-setting-top-p'],
            thinkingLevel: configuration['ai-setting-thinking-level'],
        },
        ...partialSettings,
    });
}
