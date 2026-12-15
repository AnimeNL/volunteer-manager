// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo, useState } from 'react';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import type { VolunteerTeamNote } from './volunteerScheduleData';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamLabel } from '../components/TeamDot';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

/**
 * Props accepted by the `<VolunteerNotesEditor>` component.
 */
interface VolunteerNotesEditorProps {
    editableNotes: readonly VolunteerTeamNote[];
    eventSlug: string;
    hasExistingNotes: boolean;
    userId: number;
    volunteerName: string;
}

/**
 * Builds an initial `teamSlug -> notes` map from the volunteer's editable team entries.
 */
function buildInitialValues(editableNotes: readonly VolunteerTeamNote[]): Record<string, string> {
    const initial: Record<string, string> = {};
    for (const entry of editableNotes)
        initial[entry.teamSlug] = entry.notes ?? '';

    return initial;
}

/**
 * Card-level edit icon button and responsive volunteer notes editor powered by
 * `<ResponsiveFormDialog>`.
 */
export function VolunteerNotesEditor(props: VolunteerNotesEditorProps) {
    const { editableNotes, eventSlug, hasExistingNotes, userId, volunteerName } = props;

    const [ open, setOpen ] = useState(false);

    const defaultValues = useMemo(
        () => buildInitialValues(editableNotes),
        [ editableNotes ]);

    const minRows = editableNotes.length === 1 ? 4 : 2;
    const actionLabel = hasExistingNotes ? 'Edit notes' : 'Add notes';

    async function handleSubmit(data: Record<string, string>) {
        const changedUpdates = editableNotes
            .map(entry => ({
                notes: (data[entry.teamSlug] ?? '').trim(),
                team: entry.teamSlug,
            }))
            .filter(update => update.notes !== (defaultValues[update.team] ?? '').trim());

        if (!changedUpdates.length)
            return { close: true, success: true };

        const response = await updateVolunteerNotesAction({
            event: eventSlug,
            updates: changedUpdates,
            userId,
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
                    sx={{ flexShrink: 0, mr: -0.5 }}>
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            <ResponsiveFormDialog
                closeLabel="Cancel"
                defaultValues={defaultValues}
                description="Visible to team leads. Markdown works; leave blank to clear."
                onClose={() => setOpen(false)}
                onSubmit={handleSubmit}
                open={open}
                submitLabel="Save"
                title={`Notes for ${volunteerName}`}>
                { editableNotes.map(entry => (
                    <Stack key={entry.teamId} spacing={0.75}>
                        <TeamLabel color={entry.teamColour} name={entry.teamName} />
                        <TextFieldElement
                            fullWidth
                            minRows={minRows}
                            multiline
                            name={entry.teamSlug}
                            placeholder={`Notes for ${entry.teamName}…`}
                            size="small"
                            slotProps={{
                                htmlInput: {
                                    'aria-label': `Notes for ${entry.teamName}`,
                                },
                            }} />
                    </Stack>
                )) }
            </ResponsiveFormDialog>
        </>
    );
}
