// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import type { TeamMarkdownField } from '../../components/TeamMarkdownDialog';
import { TeamMarkdownEditor } from '../../components/TeamMarkdownEditor';

import { updateEventShiftInstructionsAction } from './EventInstructionsActions';

interface EventInstructionsEditorProps {
    eventSlug: string;
    eventTitle: string;
    fields: readonly TeamMarkdownField[];
    hasExistingInstructions: boolean;
}

/**
 * Left-aligned edit button for team-scoped shift instructions.
 */
export function EventInstructionsEditor(props: EventInstructionsEditorProps) {
    return (
        <TeamMarkdownEditor
            actionLabel={props.hasExistingInstructions ? 'Edit instructions' : 'Add instructions'}
            buttonSx={{ flexShrink: 0, m: -0.625 }}
            description="Visible to volunteers in this team. Markdown works; leave blank to clear."
            fields={props.fields}
            onSave={changes => updateEventShiftInstructionsAction({
                event: props.eventSlug,
                updates: changes.map(({ key, value }) => (
                    { description: value, shiftId: Number(key) })),
            })}
            successToast={{ key: 'event-instructions', message: 'Shift instructions saved' }}
            title={`Instructions for ${props.eventTitle}`} />
    );
}
