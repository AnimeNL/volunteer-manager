// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import { SelectElement } from 'react-hook-form-mui';

import Grid from '@mui/material/Grid';

import type { ServerAction } from '@lib/serverAction';
import { BooleanSelectElement } from '@components/BooleanSelectElement';
import { FormGrid } from '@components/FormGrid';
import { GenerateButton } from './GenerateButton';
import { HiddenInput } from '@components/HiddenInput';
import { MarkdownContainer } from '@components/Markdown/MarkdownContainer';
import { ResponsiveDialog } from '@components/ResponsiveDialog';

/**
 * Array of the supported languages. Gemini supports many more, but these ones are exposed.
 */
const kLanguages = [
    'Chinese',
    'Dutch',
    'English',
    'French',
    'German',
    'Italian',
    'Japanese',
    'Korean',
    'Portuguese',
    'Spanish',
    'Turkish',
] as const;

/**
 * Props accepted by the <PromptExample> component.
 */
interface PromptExampleProps {
    /**
     * The server action that should be invoked when generating an example output.
     */
    action: ServerAction;

    /**
     * Name of the prompt that this element provides an example for.
     */
    id: string;

    /**
     * Whether to display language and personalisation selectors for communication prompts.
     */
    showMessageOptions?: boolean;

    /**
     * Title shown in the dialog displaying the generated output.
     */
    title: string;
}

/**
 * The <PromptExample> component provides the ability to preview an example version of a saved
 * prompt by executing it on a model, displaying the generated Markdown in a dialog.
 */
export function PromptExample(props: PromptExampleProps) {
    const [ generatedOutput, setGeneratedOutput ] = useState<React.ReactNode | undefined>();

    function handleClose() {
        setGeneratedOutput(undefined);
    }

    async function handleSubmit(formData: unknown) {
        const response = await props.action(formData);
        if (response.success && 'markdown' in response)
            setGeneratedOutput(response.markdown);

        return response;
    }

    const defaultValues = props.showMessageOptions
        ? { id: props.id, language: 'English', personalisation: true }
        : { id: props.id };

    return (
        <>
            <FormGrid action={handleSubmit} defaultValues={defaultValues}
                      submitButtonSlot={
                        <Grid size={{ xs: 12 }} sx={{ pb: 2 }}>
                            <GenerateButton />
                        </Grid> }>
                <HiddenInput name="id" />
                { !!props.showMessageOptions &&
                    <>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <SelectElement name="language" label="Language" size="small" fullWidth
                                           sx={{ backgroundColor: 'background.paper' }}
                                           options={
                                               kLanguages.map(label => ({ id: label, label })) } />
                        </Grid>
                        <Grid size={{ xs: 12, md: 6 }}>
                            <BooleanSelectElement name="personalisation" label="Personalisation"
                                                  size="small" fullWidth
                                                  sx={{ backgroundColor: 'background.paper' }}
                                                  options={[
                                                      { id: true, label: 'Use your example messages' },
                                                      { id: false, label: 'Use generic example messages' },
                                                  ]} />
                        </Grid>
                    </> }
            </FormGrid>
            <ResponsiveDialog open={!!generatedOutput} onClose={handleClose} title={props.title}>
                <MarkdownContainer variant="body2">
                    {generatedOutput}
                </MarkdownContainer>
            </ResponsiveDialog>
        </>
    );
}
