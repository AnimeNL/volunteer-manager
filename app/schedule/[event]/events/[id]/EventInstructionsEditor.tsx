// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { TeamMarkdownField } from '../../components/TeamMarkdownDialog';
import { TeamMarkdownEditor } from '../../components/TeamMarkdownEditor';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

/**
 * Minimal editable shift instruction entry passed to the client editor dialog.
 */
export interface EditableShiftInstruction {
    description?: string;
    shiftId: number;
    shiftName: string;
    teamColour?: string;
    teamName: string;
}

interface EventInstructionsEditorProps {
    editableInstructions: readonly EditableShiftInstruction[];
    eventSlug: string;
    eventTitle: string;
    hasExistingInstructions: boolean;
    showShiftNames: boolean;
}

/**
 * Left-aligned edit button for team-scoped shift instructions.
 */
export function EventInstructionsEditor(props: EventInstructionsEditorProps) {
    const fields: TeamMarkdownField[] = props.editableInstructions.map(entry => {
        const label = props.showShiftNames
            ? `${entry.teamName} · ${entry.shiftName}`
            : entry.teamName;
        return {
            ariaLabel: `Instructions for ${label}`,
            initialValue: entry.description,
            key: String(entry.shiftId),
            label,
            placeholder: `Instructions for ${label}…`,
            teamColour: entry.teamColour,
        };
    });

    return (
        <TeamMarkdownEditor
            actionLabel={props.hasExistingInstructions ? 'Edit instructions' : 'Add instructions'}
            buttonSx={{ flexShrink: 0, m: -0.625 }}
            description="Visible to volunteers in this team. Markdown works; leave blank to clear."
            fields={fields}
            onSave={changes => updateEventShiftInstructionsAction({
                event: props.eventSlug,
                updates: changes.map(({ key, value }) => (
                    { description: value, shiftId: Number(key) })),
            })}
            title={`Instructions for ${props.eventTitle}`} />
    );
}
