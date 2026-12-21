// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { SelectElement, TextareaAutosizeElement } from 'react-hook-form-mui';

import Grid from '@mui/material/Grid';

import type { TextGenerationComplexity } from '@lib/integrations/genai';
import { FormGrid } from '@components/FormGrid';
import { HiddenInput } from '@components/HiddenInput';
import { PromptExample } from '../../PromptExample';
import { PromptIcon } from '../../PromptIcon';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { TokenOverviewAlert } from '../../TokenOverviewAlert';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { executePromptWithExampleParameters } from '@lib/ai/Actions';
import { readSettings, type Setting } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';
import { updatePrompt } from '../../AiActions';

import { kAiSupportedModels, type AiSupportedModel } from '@lib/integrations/genai/Models';

import * as prompts from '@lib/ai/prompts';

/**
 * Gets a model label for the given `model` that will be used for the given `complexity`.
 */
function getModelLabelForComplexity(complexity: string, model: AiSupportedModel) {
    if (!Object.hasOwn(kAiSupportedModels, model))
        return complexity;

    return `${complexity} (${kAiSupportedModels[model].name})`;
}

/**
 * This <AiFeaturesPromptPage> page lists the prompt and configuration for an individual feature
 * that can be changed using the control panel. Examples can be generated on the fly.
 */
export default async function AiFeaturesPromptPage(
    props: PageProps<'/admin/system/ai/features/[id]'>)
{
    await requireAuthentication('system.internals.ai');

    const promptId = (await props.params).id;

    const promptInstances = Object.values(prompts).map(promptConstructor => new promptConstructor);
    const prompt = promptInstances.find(promptInstance => promptInstance.metadata.id === promptId);
    if (!prompt || 'hidden' in prompt.metadata || prompt.metadata.type !== 'Feature')
        notFound();

    let settingComplexity: Setting | undefined;
    if ('complexity' in prompt.metadata.settings)
        settingComplexity = prompt.metadata.settings.complexity;

    const settings = await readSettings([
        'ai-setting-text-model-high',
        'ai-setting-text-model-low',
        'ai-setting-text-model-medium',
        prompt.metadata.settings.prompt,
        ...(settingComplexity ? [ settingComplexity ] : [ ]),
    ]);

    const complexityOptions: { id: TextGenerationComplexity, label: string }[] = [
        {
            id: 'low',
            label: getModelLabelForComplexity('Low', settings['ai-setting-text-model-low']!),
        },
        {
            id: 'medium',
            label: getModelLabelForComplexity('Medium', settings['ai-setting-text-model-medium']!),
        },
        {
            id: 'high',
            label: getModelLabelForComplexity('High', settings['ai-setting-text-model-high']!),
        },
    ];

    const defaultValues = {
        id: prompt.metadata.id,
        prompt: settings[prompt.metadata.settings.prompt],
        complexity: settingComplexity ? settings[settingComplexity] : undefined,
    };

    return (
        <>
            <Section icon={ <PromptIcon id={prompt.metadata.id} /> } title={prompt.metadata.label}
                     documentation="system/ai"
                     breadcrumbs={[
                        { label: 'System', href: '/admin/system' },
                        { label: 'AI', href: '/admin/system/ai' },
                        { label: 'Features', href: '/admin/system/ai/features' },
                        { label: prompt.metadata.label },
                     ]}>
                <SectionIntroduction>
                    {prompt.metadata.description}
                </SectionIntroduction>
            </Section>
            <Section tabs back="Back to features" noHeader>
                <FormGrid action={updatePrompt} defaultValues={defaultValues}>
                    <Grid size={{ xs: 12 }}>
                        <TokenOverviewAlert prompt={prompt} />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <HiddenInput name="id" />
                        <TextareaAutosizeElement name="prompt" label="Prompt template" size="small"
                                                 fullWidth />
                    </Grid>
                    { !!settingComplexity &&
                        <Grid size={{ xs: 12 }}>
                            <SelectElement name="complexity" label="Prompt complexity" size="small"
                                           fullWidth options={complexityOptions} />
                        </Grid> }
                </FormGrid>
            </Section>
            <Section noHeader>
                <PromptExample action={executePromptWithExampleParameters} id={prompt.metadata.id}
                               title="Generated text" />
            </Section>
        </>
    );
}

export const generateMetadata =
    createGenerateMetadataFn({ prompt: 'id' }, 'Features', 'AI', 'System');
