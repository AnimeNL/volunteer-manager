// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { notFound } from 'next/navigation';
import { z } from 'zod/v4';

import { LogBuilder } from '@lib/log';
import { PromptExecutor } from '@lib/ai/PromptExecutor';
import { PromptFactory } from '@lib/ai/PromptFactory';
import { PromptValidator } from '@lib/ai/PromptValidator';
import { createAiClient } from '@lib/integrations/genai';
import { executeServerAction } from '@lib/serverAction';
import { requireAuthentication } from '@lib/auth';
import { writeExampleMessages } from '@lib/ai/ExampleMessages';
import { writeSecret } from '@lib/Secrets';
import { writeSetting, writeSettings } from '@lib/Settings';

import { kAiSupportedModelIdentifiers } from '@lib/integrations/genai/Models';
import { kMaskedSecret } from '@app/admin/components/MaskedSecret';

/**
 * Zod type that describes information required in order to execute a decision in the playground.
 */
const kExecuteDecisionPlaygroundData = z.object({
    type: z.enum([ 'noul', 'score' ]),
    context: z.string().nonempty(),
    instructions: z.string().nonempty(),
    truthy: z.string().optional(),
    falsy: z.string().optional(),
    criteria: z.string().optional(),
});

/**
 * Server action to execute a structured decision from the Decision Playground.
 */
export async function executeDecisionPlayground(formData: unknown) {

    return executeServerAction(formData, kExecuteDecisionPlaygroundData, async data => {
        await requireAuthentication('system.internals.ai');

        try {
            const client = await createAiClient();

            switch (data.type) {
                case 'noul': {
                    const truthy = data.truthy?.trim();
                    const falsy = data.falsy?.trim();

                    const [ decisionResult ] = await client.decide({
                        context: data.context,
                        decisions: [
                            {
                                type: 'noul',
                                instructions: data.instructions,
                                ...((truthy || falsy) ? {
                                    criteria: {
                                        ...(truthy ? { truthy } : {}),
                                        ...(falsy ? { falsy } : {}),
                                    },
                                } : {}),
                            },
                        ],
                    });

                    return {
                        success: true,
                        decisionResult,
                    };
                }

                case 'score': {
                    const criteria = (data.criteria ?? '')
                        .split('\n')
                        .map(line => line.trim())
                        .filter(line => line.length > 0);

                    if (criteria.length < 2)
                        return { success: false, error: 'At least two criteria are required.' };

                    const [ decisionResult ] = await client.decide({
                        context: data.context,
                        decisions: [
                            {
                                type: 'score',
                                instructions: data.instructions,
                                criteria,
                            },
                        ],
                    });

                    return {
                        success: true,
                        decisionCriteria: criteria,
                        decisionResult,
                    };
                }
            }
        } catch (error: unknown) {
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    });
}

/**
 * Zod type that describes information required in order to execute a model.
 */
const kExecuteModelPlaygroundData = z.object({
    model: z.enum([ 'image', 'text' ]),
    prompt: z.string().nonempty(),
    attachment: z.array(z.instanceof(File)).optional(),
});

/**
 * Server action to execute a selected AI model from the Model Playground.
 */
export async function executeModelPlayground(formData: unknown) {

    return executeServerAction(formData, kExecuteModelPlaygroundData, async (data, props) => {
        await requireAuthentication('system.internals.ai');

        const client = await createAiClient();

        let generatedImage: string | undefined;
        let generatedText: string | undefined;

        switch (data.model) {
            case 'image': {
                const attachments = data.attachment
                    ? await Promise.all(data.attachment.map(async entry => ({
                        bytes: await entry.bytes(),
                        mimeType: entry.type,
                    })))
                    : undefined;

                const response = await client.safeGenerateImage({
                    aspectRatio: '4:3',
                    attachments,
                    prompt: data.prompt,
                });

                if (!response.success)
                    return { success: false, error: response.error };

                generatedImage = response.data;
                break;
            }

            case 'text': {
                const response = await client.safeGenerateText({
                    complexity: 'low',
                    prompt: data.prompt,
                });

                if (!response.success)
                    return { success: false, error: response.error };

                generatedText = response.text;
                break;
            }
        }

        return {
            success: true,
            generatedImage,
            generatedText,
        };
    });
}

/**
 * Zod type that describes information required in order to update example messages.
 */
const kUpdateExampleMessagesData = z.object({
    exampleMessages: z.array(z.string().nullish()),
});

/**
 * Server action to update the example messages that can be consumed by AI.
 */
export async function updateExampleMessages(formData: unknown) {
    return executeServerAction(formData, kUpdateExampleMessagesData, async (data, props) => {
        await requireAuthentication('system.internals.ai');

        const exampleMessages = await writeExampleMessages(data.exampleMessages as string[]);

        const prompt = PromptFactory.createById('personality-description-prompt');
        if (!prompt)
            notFound();

        const executor = PromptExecutor.forPrompt(prompt);
        const personality = await executor.execute({
            input: JSON.stringify(exampleMessages),
        });

        if (!personality.success)
            return { success: false, error: 'Unable to generate the default style description' };

        await writeSetting('ai-communication-personality-prompt', personality.text);

        return {
            success: true,
            refresh: true,  // resets the form fields
        };
    });
}

/**
 * Zod type that describes information required in ordr to upload model settings.
 */
const kUpdateModelSettingsData = z.object({
    decisionModel: z.enum(kAiSupportedModelIdentifiers),
    imageModel: z.enum(kAiSupportedModelIdentifiers),
    textModelHigh: z.enum(kAiSupportedModelIdentifiers),
    textModelLow: z.enum(kAiSupportedModelIdentifiers),
    textModelMedium: z.enum(kAiSupportedModelIdentifiers),
    geminiApiKey: z.string().nonempty(),
    geminiApi: z.enum([ 'Gemini', 'GeminiEnterprise' ]),

    temperature: z.number().min(0).max(2),
    thinkingLevel: z.enum([ 'minimal', 'low', 'medium', 'high' ]),
    topP: z.number().min(0).max(1),
});

/**
 * Server action to update the model settings used by the system globally.
 */
export async function updateModelSettings(formData: unknown) {
    return executeServerAction(formData, kUpdateModelSettingsData, async (data, props) => {
        await requireAuthentication('system.internals.ai');

        await writeSettings({
            'ai-setting-decision-model': data.decisionModel,
            'ai-setting-gemini-api': data.geminiApi,
            'ai-setting-image-model': data.imageModel,
            'ai-setting-text-model-high': data.textModelHigh,
            'ai-setting-text-model-low': data.textModelLow,
            'ai-setting-text-model-medium': data.textModelMedium,
            'ai-setting-temperature': data.temperature,
            'ai-setting-thinking-level': data.thinkingLevel,
            'ai-setting-top-p': data.topP,
        });

        if (data.geminiApiKey !== kMaskedSecret)
            await writeSecret('ai-setting-gemini-api-key', data.geminiApiKey);

        LogBuilder.for('UpdateIntegrationSettings')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                integration: 'Generative AI',
            });

        return { success: true };
    });
}

/**
 * Zod type that describes information required in order to update a particular prompt.
 */
const kUpdatePromptData = z.object({
    id: z.string().nonempty(),
    prompt: z.string().nonempty(),
    complexity: z.enum([ 'low', 'medium', 'high' ]).optional(),
    systemPrompt: z.string().nullish(),
});

/**
 * Server action to update the system prompt used in generated communication.
 */
export async function updatePrompt(formData: unknown) {
    return executeServerAction(formData, kUpdatePromptData, async (data, props) => {
        await requireAuthentication('system.internals.ai');

        const prompt = PromptFactory.createById(data.id, data.prompt);
        if (!prompt)
            notFound();

        const promptValidator = PromptValidator.forPrompt(prompt);

        const verdict = await promptValidator.validate();
        if (!verdict.ok)
            return { success: false, error: verdict.errors.join('\n') };

        LogBuilder.for('UpdateAiPrompt')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                prompt: prompt.metadata.label,
            });

        await writeSetting(prompt.metadata.settings.prompt, data.prompt);
        if (!!data.complexity && !!prompt.metadata.settings.complexity)
            await writeSetting(prompt.metadata.settings.complexity, data.complexity);
        if (!!prompt.metadata.settings.systemPrompt && data.systemPrompt !== undefined) {
            await writeSetting(
                prompt.metadata.settings.systemPrompt, data.systemPrompt?.trim() || undefined);
        }

        return { success: true };
    });
}
