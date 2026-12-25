// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { TeamMarkdownField } from '../components/TeamMarkdownDialog';
import type { VolunteerNoteItem } from './VolunteerNotesDisclosure';
import type { VolunteerTeamNote } from './VolunteerDirectory';
import { Markdown } from '@components/Markdown';
import { VolunteerNotesDisclosure } from './VolunteerNotesDisclosure';

/**
 * Props accepted by the `<VolunteerNotesCard>` component.
 */
interface VolunteerNotesCardProps {
    /**
     * Slug of the active festival event.
     */
    eventSlug: string;

    /**
     * Team-scoped notes visible or editable for the volunteer.
     */
    notes: readonly VolunteerTeamNote[];

    /**
     * Identifier of the volunteer whose notes are displayed or edited.
     */
    userId?: number;

    /**
     * Display name of the volunteer for the edit dialog title.
     */
    volunteerName: string;
}

/**
 * Displays team-scoped volunteer notes inside a compact, collapsed-by-default Material Design 3
 * disclosure pill so private notes stay hidden from shoulder-surfing on site. Pre-renders
 * `<Markdown>` on the server before handing off interactive disclosure and editing to
 * `<VolunteerNotesDisclosure>`.
 */
export function VolunteerNotesCard(props: VolunteerNotesCardProps) {
    const { eventSlug, notes, userId, volunteerName } = props;

    const populatedNotes = notes.filter(entry => !!entry.notes);
    const editableFields: TeamMarkdownField[] = userId !== undefined
        ? notes.filter(entry => entry.canEdit).map(entry => ({
            ariaLabel: `Notes for ${entry.teamName}`,
            initialValue: entry.notes,
            key: entry.teamSlug,
            label: entry.teamName,
            placeholder: `Notes for ${entry.teamName}…`,
            teamColour: entry.teamColour,
            teamColourDark: entry.teamColourDark,
        }))
        : [ /* none */ ];

    if (!populatedNotes.length && !editableFields.length)
        return null;

    const entries: VolunteerNoteItem[] = populatedNotes.map(entry => ({
        content: <Markdown content={entry.notes!} variant="body2" />,
        teamColour: entry.teamColour,
        teamColourDark: entry.teamColourDark,
        teamId: entry.teamId,
        teamName: entry.teamName,
    }));

    return (
        <VolunteerNotesDisclosure
            editableFields={editableFields}
            entries={entries}
            eventSlug={eventSlug}
            showTeamName={notes.length > 1}
            userId={userId}
            volunteerName={volunteerName} />
    );
}
