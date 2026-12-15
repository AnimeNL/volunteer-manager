// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo, useState } from 'react';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamLabel } from '../../components/TeamDot';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

/**
 * Shift-level instructions entry resolved for an event activity and team.
 */
export interface EventShiftInstruction {
    canEdit: boolean;
    description?: string;
    shiftId: number;
    shiftName: string;
    teamColour?: string;
    teamId: number;
    teamName: string;
}

/**
 * Props accepted by the `<EventInstructionsEditor>` component.
 */
interface EventInstructionsEditorProps {
    editableInstructions: readonly EventShiftInstruction[];
    eventSlug: string;
    eventTitle: string;
    hasExistingInstructions: boolean;
    showShiftNames: boolean;
}

/**
 * Builds an initial `shiftId -> description` map from the editable shift instruction entries.
 */
function buildInitialValues(
    editableInstructions: readonly EventShiftInstruction[]): Record<string, string>
{
    const initial: Record<string, string> = {};
    for (const entry of editableInstructions)
        initial[String(entry.shiftId)] = entry.description ?? '';

    return initial;
}

/**
 * Left-aligned edit icon button and responsive shift instructions editor powered by
 * `<ResponsiveFormDialog>`.
 */
export function EventInstructionsEditor(props: EventInstructionsEditorProps) {
    const {
        editableInstructions,
        eventSlug,
        eventTitle,
        hasExistingInstructions,
        showShiftNames,
    } = props;

    const [ open, setOpen ] = useState(false);

    const defaultValues = useMemo(
        () => buildInitialValues(editableInstructions),
        [ editableInstructions ]);

    const minRows = editableInstructions.length === 1 ? 4 : 2;
    const actionLabel = hasExistingInstructions ? 'Edit instructions' : 'Add instructions';

    async function handleSubmit(data: Record<string, string>) {
        const changedUpdates = editableInstructions
            .map(entry => ({
                description: (data[String(entry.shiftId)] ?? '').trim(),
                shiftId: entry.shiftId,
            }))
            .filter(update => update.description !== (defaultValues[String(update.shiftId)] ?? '').trim());

        if (!changedUpdates.length)
            return { close: true, success: true };

        const response = await updateEventShiftInstructionsAction({
            event: eventSlug,
            updates: changedUpdates,
        });

        if (response.success)
            return { close: true, refresh: true, success: true };

        return response;
    }

    return (
        <>
            <Tooltip title={actionLabel}>
                <IconButton
                    aria-label={actionLabel}
                    color="primary"
                    onClick={() => setOpen(true)}
                    size="small"
                    sx={{ flexShrink: 0, ml: -0.5, mt: -0.375 }}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            <ResponsiveFormDialog
                closeLabel="Cancel"
                defaultValues={defaultValues}
                description="Visible to volunteers in this team. Markdown works; leave blank to clear."
                onClose={() => setOpen(false)}
                onSubmit={handleSubmit}
                open={open}
                submitLabel="Save"
                title={`Instructions for ${eventTitle}`}>
                { editableInstructions.map(entry => {
                    const label = showShiftNames
                        ? `${entry.teamName} · ${entry.shiftName}`
                        : entry.teamName;

                    return (
                        <Stack key={entry.shiftId} spacing={0.75}>
                            <TeamLabel color={entry.teamColour} name={label} />
                            <TextFieldElement
                                fullWidth
                                minRows={minRows}
                                multiline
                                name={String(entry.shiftId)}
                                placeholder={`Instructions for ${label}…`}
                                size="small"
                                slotProps={{
                                    htmlInput: {
                                        'aria-label': `Instructions for ${label}`,
                                    },
                                }} />
                        </Stack>
                    );
                }) }
            </ResponsiveFormDialog>
        </>
    );
}
