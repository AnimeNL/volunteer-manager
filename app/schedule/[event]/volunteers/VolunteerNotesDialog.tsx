// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo } from 'react';

import { TextFieldElement } from '@components/proxy/react-hook-form-mui';

import Stack from '@mui/material/Stack';

import type { VolunteerTeamNote } from './VolunteerDirectory';
import { ResponsiveFormDialog } from '@components/ResponsiveFormDialog';
import { TeamLabel } from '../components/TeamDot';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

/**
 * Props accepted by the `<VolunteerNotesDialog>` component.
 */
interface VolunteerNotesDialogProps {
    editableNotes: readonly VolunteerTeamNote[];
    eventSlug: string;
    onClose: () => void;
    open: boolean;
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
 * Responsive volunteer notes editor powered by `<ResponsiveFormDialog>`.
 */
export function VolunteerNotesDialog(props: VolunteerNotesDialogProps) {
    const { editableNotes, eventSlug, onClose, open, userId, volunteerName } = props;

    const defaultValues = useMemo(
        () => buildInitialValues(editableNotes),
        [ editableNotes ]);

    const minRows = editableNotes.length === 1 ? 4 : 2;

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
        <ResponsiveFormDialog
            closeLabel="Cancel"
            defaultValues={defaultValues}
            description="Visible to team leads. Markdown works; leave blank to clear."
            onClose={onClose}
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
    );
}
