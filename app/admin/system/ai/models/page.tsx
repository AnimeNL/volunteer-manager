// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { SelectElement, SliderElement } from '@components/proxy/react-hook-form-mui';

import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';

import type { GeminiApi, TextGenerationThinkingLevel } from '@lib/integrations/genai/Client';
import { DecisionPlayground } from './DecisionPlayground';
import { FormGrid } from '@components/FormGrid';
import { GeminiIcon } from '@app/admin/components/icons/GeminiIcon';
import { GeminiModelSelect } from './GeminiModelSelect';
import { MaskedTextFieldElement } from '@app/admin/components/MaskedTextFieldElement';
import { ModelPlayground } from './ModelPlayground';
import { Section } from '@app/admin/components/Section';
import { SectionIntroduction } from '@app/admin/components/SectionIntroduction';
import { createGenerateMetadataFn } from '@app/admin/lib/generatePageMetadata';
import { readSecret } from '@lib/Secrets';
import { readSettings } from '@lib/Settings';
import { requireAuthentication } from '@lib/auth';

import { kAiSupportedModelIdentifiers } from '@lib/integrations/genai/Models';
import { kMaskedSecret } from '@app/admin/components/MaskedSecret';

import * as actions from '../AiActions';

/**
 * Labels for the specific Gemini API that should be used by the system.
 */
const kGeminiApiOptions: { id: GeminiApi, label: string }[] = [
    { id: 'Gemini', label: 'Gemini' },
    { id: 'GeminiEnterprise', label: 'Gemini Enterprise' },
];

/**
 * Labels for the degree of thinking the model is expected to do.
 */
const kThinkingLevelOptions: { id: TextGenerationThinkingLevel, label: string }[] = [
    { id: 'minimal', label: 'Minimal' },
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
];

/**
 * The models page allows the administrator to configure which models should be used for different
 * use cases. There are only very few settings available, and there is a "test" button to, in real
 * time, verify whether the integrations are working as expected.
 */
export default async function ModelsAiPage() {
    const { access } = await requireAuthentication('system.internals.ai');
    const canRevealSecrets = access.can('root');

    const [ settings, geminiApiKey ] = await Promise.all([
        readSettings([
            'ai-setting-decision-model',
            'ai-setting-gemini-api',
            'ai-setting-image-model',
            'ai-setting-text-model-high',
            'ai-setting-text-model-low',
            'ai-setting-text-model-medium',
            'ai-setting-temperature',
            'ai-setting-thinking-level',
            'ai-setting-top-p',
        ]),
        readSecret('ai-setting-gemini-api-key'),
    ]);

    const kDefaultDecisionModel = kAiSupportedModelIdentifiers['gemini-decision-1'];
    const kDefaultImageModel = kAiSupportedModelIdentifiers['gemini-3.1-flash-image'];
    const kDefaultTextModel = kAiSupportedModelIdentifiers['gemini-3.8-flash'];

    const defaultValues = {
        decisionModel: settings['ai-setting-decision-model'] ?? kDefaultDecisionModel,
        imageModel: settings['ai-setting-image-model'] ?? kDefaultImageModel,
        textModelHigh: settings['ai-setting-text-model-high'] ?? kDefaultTextModel,
        textModelLow: settings['ai-setting-text-model-low'] ?? kDefaultTextModel,
        textModelMedium: settings['ai-setting-text-model-medium'] ?? kDefaultTextModel,
        geminiApiKey: geminiApiKey ? kMaskedSecret : '',
        geminiApi: settings['ai-setting-gemini-api'],

        temperature: settings['ai-setting-temperature'] ?? 0,
        thinkingLevel: settings['ai-setting-thinking-level'] ?? 'medium',
        topP: settings['ai-setting-top-p'] ?? 0,
    };

    return (
        <>
            <Section icon={ <GeminiIcon /> } title="Models"
                     documentation="system/ai"
                     breadcrumbs={[
                        { label: 'System', href: '/admin/system' },
                        { label: 'AI', href: '/admin/system/ai' },
                        { label: 'Models' },
                     ]}>
                <SectionIntroduction>
                    We integrate with the Gemini APIs and have access to a broad variety of models,
                    each appropriate for different use cases.
                </SectionIntroduction>
            </Section>
            <Section tabs noHeader>
                <FormGrid action={actions.updateModelSettings} defaultValues={defaultValues}>
                    <Grid size={{ xs: 12 }} sx={{ my: -1 }}>
                        <Typography variant="h6">
                            Model selection
                        </Typography>
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <GeminiModelSelect name="decisionModel" label="Decision API" />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <GeminiModelSelect name="imageModel" label="Image Generation Model" />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <GeminiModelSelect name="textModelHigh"
                                           label="Text Generation (high complexity)" />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <GeminiModelSelect name="textModelMedium"
                                           label="Text Generation (medium complexity)" />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <GeminiModelSelect name="textModelLow"
                                           label="Text Generation (low complexity)" />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <MaskedTextFieldElement
                            name="geminiApiKey" label="Gemini API Key" size="small" fullWidth
                            type="password"
                            secretValue={ canRevealSecrets ? geminiApiKey : undefined } />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                        <Divider />
                    </Grid>

                    <Grid size={{ xs: 12 }} sx={{ my: -1 }}>
                        <Typography variant="h6">
                            Model configuration
                        </Typography>
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SelectElement name="geminiApi" label="Gemini API" size="small" fullWidth
                                       options={kGeminiApiOptions} />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SelectElement name="thinkingLevel" label="Thinking level" size="small"
                                       fullWidth options={kThinkingLevelOptions} />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SliderElement name="temperature" label="Temperature" size="small"
                                       min={0} max={2} step={0.05} />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <SliderElement name="topP" label="Top P" size="small" min={0} max={1}
                                       step={0.05} />
                    </Grid>
                </FormGrid>
            </Section>
            <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, md: 6 }}>
                    <Paper sx={{ padding: 2, height: '100%' }}>
                        <ModelPlayground label="Text generation prompt" model="text"
                                         serverAction={actions.executeModelPlayground} />
                    </Paper>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <Paper sx={{ padding: 2, height: '100%' }}>
                        <ModelPlayground label="Image generation prompt" model="image"
                                         enableAttachment
                                         serverAction={actions.executeModelPlayground} />
                    </Paper>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <Paper sx={{ padding: 2, height: '100%' }}>
                        <DecisionPlayground title="Binary decision (noul)" type="noul"
                                            serverAction={actions.executeDecisionPlayground} />
                    </Paper>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <Paper sx={{ padding: 2, height: '100%' }}>
                        <DecisionPlayground title="Scored decision (score)" type="score"
                                            serverAction={actions.executeDecisionPlayground} />
                    </Paper>
                </Grid>
            </Grid>
        </>
    );
}

export const generateMetadata = createGenerateMetadataFn('Models', 'AI', 'System');
