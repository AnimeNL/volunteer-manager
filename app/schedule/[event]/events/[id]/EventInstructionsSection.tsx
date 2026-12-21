// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { EditableShiftInstruction } from './EventInstructionsEditor';
import { EventInstructionsEditor } from './EventInstructionsEditor';
import { Markdown } from '@components/Markdown';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamLabel } from '../../components/TeamDot';

/**
 * Server-side shift instruction entry resolved for an event activity and team.
 */
export interface EventShiftInstruction extends EditableShiftInstruction {
    canEdit: boolean;
    teamId: number;
}

/**
 * Props accepted by the `<EventInstructionsSection>` component.
 */
interface EventInstructionsSectionProps {
    eventSlug: string;
    eventTitle: string;
    instructions: readonly EventShiftInstruction[];
}

/**
 * Displays team-scoped shift instructions for an event inside an Option A `<ScheduleSection>`
 * conjoined card, with an inline left-aligned editor trigger when the viewer can update shifts.
 */
export function EventInstructionsSection(props: EventInstructionsSectionProps) {
    const { eventSlug, eventTitle, instructions } = props;

    const populated: EventShiftInstruction[] = [];
    const editable: EditableShiftInstruction[] = [];
    const seenTeamIds = new Set<number>();
    let showShiftNames = false;

    for (const entry of instructions) {
        if (entry.description)
            populated.push(entry);
        if (entry.canEdit) {
            editable.push({
                description: entry.description,
                shiftId: entry.shiftId,
                shiftName: entry.shiftName,
                teamColour: entry.teamColour,
                teamName: entry.teamName,
            });
        }
        if (seenTeamIds.has(entry.teamId))
            showShiftNames = true;
        else
            seenTeamIds.add(entry.teamId);
    }

    if (!populated.length && !editable.length)
        return null;

    const showTeamHeaders = instructions.length > 1;
    const editor = editable.length > 0 ? (
        <EventInstructionsEditor
            editableInstructions={editable}
            eventSlug={eventSlug}
            eventTitle={eventTitle}
            hasExistingInstructions={populated.length > 0}
            showShiftNames={showShiftNames} />
    ) : undefined;

    return (
        <ScheduleSection title="Instructions">
            { !populated.length &&
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', px: 1.5, py: 1.125 }}>
                    {editor}
                    <Typography color="textSecondary" sx={{ fontStyle: 'italic' }} variant="body2">
                        No instructions have been written yet…
                    </Typography>
                </Stack> }
            { populated.map((entry, index) => {
                const label = showShiftNames
                    ? `${entry.teamName} · ${entry.shiftName}`
                    : entry.teamName;
                const leading = index === 0
                    ? (editor ?? (!showTeamHeaders
                        ? <AssignmentOutlinedIcon
                            fontSize="small"
                            sx={{ color: 'text.secondary' }} />
                        : undefined))
                    : undefined;

                return (
                    <Stack
                        key={entry.shiftId}
                        direction="row"
                        spacing={1.5}
                        sx={{ alignItems: 'flex-start', px: 1.5, py: 1.125 }}>
                        { !!leading &&
                            <Box sx={{ display: 'inline-flex', flexShrink: 0, mt: 0.25 }}>
                                {leading}
                            </Box> }
                        { !!editor && index > 0 &&
                            <Box sx={{ flexShrink: 0, width: 20 }} /> }
                        <Stack spacing={0.5} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                            { showTeamHeaders &&
                                <TeamLabel color={entry.teamColour} name={label} /> }
                            <Markdown content={entry.description!} variant="body2" />
                        </Stack>
                    </Stack>
                );
            }) }
        </ScheduleSection>
    );
}
