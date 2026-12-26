// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { TextFieldElement } from 'react-hook-form-mui';

import Stack from '@mui/material/Stack';

import type { ServerActionResult } from '@lib/serverAction';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamLabel } from './TeamDot';
import { useScheduleToast } from './ScheduleToastProvider';

/**
 * Single team-scoped markdown textarea field rendered inside `<TeamMarkdownDialog>`.
 */
export interface TeamMarkdownField {
    ariaLabel: string;
    initialValue?: string;
    key: string;
    label: string;
    placeholder: string;
    teamColour?: string;
    teamColourDark?: string;
}

interface TeamMarkdownDialogProps {
    description: string;
    fields: readonly TeamMarkdownField[];
    onClose: () => void;
    onSave: (changes: { key: string; value: string }[]) => Promise<ServerActionResult>;
    open: boolean;
    successToast?: { key?: string; message: string };
    title: string;
}

/**
 * Shared responsive editor dialog for one or more team-scoped markdown fields.
 */
export function TeamMarkdownDialog(props: TeamMarkdownDialogProps) {
    const { description, fields, onClose, onSave, open, successToast, title } = props;
    const { showToast } = useScheduleToast();

    const defaultValues: Record<string, string> = {};
    for (const field of fields)
        defaultValues[field.key] = field.initialValue ?? '';

    const minRows = fields.length === 1 ? 4 : 2;

    async function handleSubmit(data: Record<string, string>) {
        const changes: { key: string; value: string }[] = [];
        for (const field of fields) {
            const value = (data[field.key] ?? '').trim();
            if (value !== defaultValues[field.key].trim())
                changes.push({ key: field.key, value });
        }

        if (!changes.length)
            return { close: true, success: true };

        const response = await onSave(changes);
        if (!response.success)
            return response;

        if (successToast) {
            showToast({
                durationMs: 2500,
                key: successToast.key,
                message: successToast.message,
                tone: 'success',
            });
        }

        return { close: true, refresh: true, success: true };
    }

    return (
        <ResponsiveFormDialog
            closeLabel="Cancel"
            defaultValues={defaultValues}
            description={description}
            onClose={onClose}
            onSubmit={handleSubmit}
            open={open}
            submitLabel="Save"
            title={title}>
            { fields.map(field => (
                <Stack key={field.key} spacing={0.75}>
                    <TeamLabel
                        colour={field.teamColour}
                        colourDark={field.teamColourDark}
                        name={field.label} />
                    <TextFieldElement
                        fullWidth
                        minRows={minRows}
                        multiline
                        name={field.key}
                        placeholder={field.placeholder}
                        size="small"
                        slotProps={{ htmlInput: { 'aria-label': field.ariaLabel } }} />
                </Stack>
            )) }
        </ResponsiveFormDialog>
    );
}
