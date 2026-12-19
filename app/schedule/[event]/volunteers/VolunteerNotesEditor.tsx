// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { TeamMarkdownField } from '../components/TeamMarkdownDialog';
import type { VolunteerTeamNote } from './VolunteerDirectory';
import { TeamMarkdownEditor } from '../components/TeamMarkdownEditor';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

interface VolunteerNotesEditorProps {
    editableNotes: readonly VolunteerTeamNote[];
    eventSlug: string;
    hasExistingNotes: boolean;
    userId: number;
    volunteerName: string;
}

/**
 * Card-level edit button for team-scoped volunteer notes.
 */
export function VolunteerNotesEditor(props: VolunteerNotesEditorProps) {
    const fields: TeamMarkdownField[] = props.editableNotes.map(entry => ({
        ariaLabel: `Notes for ${entry.teamName}`,
        initialValue: entry.notes,
        key: entry.teamSlug,
        label: entry.teamName,
        placeholder: `Notes for ${entry.teamName}…`,
        teamColour: entry.teamColour,
    }));

    return (
        <TeamMarkdownEditor
            actionLabel={props.hasExistingNotes ? 'Edit notes' : 'Add notes'}
            buttonSx={{ flexShrink: 0, mr: -0.5 }}
            description="Visible to team leads. Markdown works; leave blank to clear."
            fields={fields}
            onSave={changes => updateVolunteerNotesAction({
                event: props.eventSlug,
                updates: changes.map(({ key, value }) => ({ notes: value, team: key })),
                userId: props.userId,
            })}
            title={`Notes for ${props.volunteerName}`} />
    );
}
