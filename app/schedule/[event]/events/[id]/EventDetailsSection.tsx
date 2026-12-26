// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import EighteenUpRatingOutlinedIcon from '@mui/icons-material/EighteenUpRatingOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';

import type { TeamMarkdownField } from '../../components/TeamMarkdownDialog';
import { EventDescriptionRow } from './EventDescriptionRow';
import { EventInstructionsEditor } from './EventInstructionsEditor';
import { Markdown } from '@components/Markdown';
import { ScheduleList, ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamLabel } from '../../components/TeamDot';
import { pluralize } from '../../lib/format';

/**
 * Server-side shift instruction entry resolved for an event activity and team.
 */
export interface EventShiftInstruction {
    canEdit: boolean;
    description?: string;
    shiftId: number;
    shiftName: string;
    teamColour?: string;
    teamColourDark?: string;
    teamId: number;
    teamName: string;
}

/**
 * Props accepted by the `<EventDetailsSection>` component.
 */
interface EventDetailsSectionProps {
    adultsOnly?: boolean;
    description?: string;
    eventSlug: string;
    eventTitle: string;
    instructions: readonly EventShiftInstruction[];
    maxVisitors?: number;
    url?: string;
    /**
     * When set, renders a warning row at the top of the Details section for internal or hidden
     * events.
     */
    visibility?: 'hidden' | 'internal';
}

/**
 * Renders the visibility warning row for internal or hidden events.
 */
function EventVisibilityRow(props: { visibility: 'hidden' | 'internal' }) {
    const { visibility } = props;
    const visibilityLabel = visibility === 'internal'
        ? 'Not listed on the public programme'
        : 'Don’t share with visitors';
    const visibilityChip = visibility === 'internal' ? 'Internal' : 'Hidden';

    return (
        <Stack
            direction="row"
            spacing={1.5}
            sx={{
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 1.5,
                py: 1.125,
            }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                <VisibilityOffOutlinedIcon
                    color="warning"
                    fontSize="small"
                    sx={{ flexShrink: 0 }} />
                <Typography sx={{ color: 'warning.main', fontWeight: 500 }} variant="body2">
                    {visibilityLabel}
                </Typography>
            </Stack>
            <Chip color="warning" label={visibilityChip} size="small" variant="tonal" />
        </Stack>
    );
}

/**
 * Renders team-scoped shift instruction rows (or an editable placeholder when none exist yet).
 */
function EventInstructionsRows(props: {
    editor?: React.ReactNode;
    populated: readonly EventShiftInstruction[];
    showShiftNames: boolean;
    showTeamHeaders: boolean;
}) {
    const { editor, populated, showShiftNames, showTeamHeaders } = props;

    if (!populated.length) {
        if (!editor)
            return null;

        return (
            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: 'center', px: 1.5, py: 1.125 }}>
                {editor}
                <Typography color="textSecondary" sx={{ fontStyle: 'italic' }} variant="body2">
                    No instructions have been written yet…
                </Typography>
            </Stack>
        );
    }

    return (
        <>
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
                                <TeamLabel
                                    colour={entry.teamColour}
                                    colourDark={entry.teamColourDark}
                                    name={label} /> }
                            <Markdown content={entry.description!} variant="body2" />
                        </Stack>
                    </Stack>
                );
            }) }
        </>
    );
}

/**
 * Displays event details in a segmented Material Design 3 `<ScheduleSection>` grouping operational
 * rows (visibility warning and team shift instructions) separately from public programme details
 * (description, capacity, age restriction, and website link).
 */
export function EventDetailsSection(props: EventDetailsSectionProps) {
    const { adultsOnly, description, eventSlug, eventTitle, instructions, maxVisitors, url,
        visibility } = props;

    const populated: EventShiftInstruction[] = [];
    const seenTeamIds = new Set<number>();
    let showShiftNames = false;

    for (const entry of instructions) {
        if (entry.description)
            populated.push(entry);
        if (seenTeamIds.has(entry.teamId))
            showShiftNames = true;
        else
            seenTeamIds.add(entry.teamId);
    }

    const editableFields: TeamMarkdownField[] = instructions
        .filter(entry => entry.canEdit)
        .map(entry => {
            const label = showShiftNames
                ? `${entry.teamName} · ${entry.shiftName}`
                : entry.teamName;
            return {
                ariaLabel: `Instructions for ${label}`,
                initialValue: entry.description,
                key: String(entry.shiftId),
                label,
                placeholder: `Instructions for ${label}…`,
                teamColour: entry.teamColour,
                teamColourDark: entry.teamColourDark,
            };
        });

    const hasInstructions = populated.length > 0 || editableFields.length > 0;
    const hasOperationalGroup = !!visibility || hasInstructions;
    const hasPublicGroup = !!description || !!maxVisitors || !!adultsOnly || !!url;

    if (!hasOperationalGroup && !hasPublicGroup)
        return null;

    const editor = editableFields.length > 0 ? (
        <EventInstructionsEditor
            eventSlug={eventSlug}
            eventTitle={eventTitle}
            fields={editableFields}
            hasExistingInstructions={populated.length > 0} />
    ) : undefined;

    return (
        <ScheduleSection title="Details" variant="segmented">
            { hasOperationalGroup &&
                <ScheduleList>
                    { !!visibility && <EventVisibilityRow visibility={visibility} /> }
                    { hasInstructions &&
                        <EventInstructionsRows
                            editor={editor}
                            populated={populated}
                            showShiftNames={showShiftNames}
                            showTeamHeaders={instructions.length > 1} /> }
                </ScheduleList> }
            { hasPublicGroup &&
                <ScheduleList>
                    { !!description && <EventDescriptionRow description={description} /> }
                    { !!maxVisitors &&
                        <ScheduleListRow
                            leading={
                                <GroupsOutlinedIcon
                                    fontSize="small"
                                    sx={{ color: 'text.secondary' }} />
                            }
                            title="Capacity"
                            trailing={pluralize(maxVisitors, 'visitor')} /> }
                    { !!adultsOnly &&
                        <ScheduleListRow
                            leading={ <EighteenUpRatingOutlinedIcon fontSize="small" color="error" /> }
                            title="Age restriction"
                            trailing={
                                <Box component="span" sx={{ color: 'error.main', fontWeight: 500 }}>
                                    Adults only
                                </Box>
                            } /> }
                    { !!url &&
                        <ButtonBase
                            component="a"
                            href={url}
                            rel="noopener noreferrer"
                            sx={{
                                alignItems: 'center',
                                color: 'primary.main',
                                display: 'flex',
                                gap: 1.5,
                                justifyContent: 'space-between',
                                px: 1.5,
                                py: 1.125,
                                textDecoration: 'none',
                                transition: 'background-color 200ms cubic-bezier(0.4, 0, 0.2, 1)',
                                width: '100%',
                                '&:hover': { bgcolor: 'action.hover' },
                            }}
                            target="_blank">
                            <Stack
                                direction="row"
                                spacing={1.5}
                                sx={{ alignItems: 'center', minWidth: 0 }}>
                                <LanguageOutlinedIcon fontSize="small" />
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    AnimeCon website
                                </Typography>
                            </Stack>
                            <OpenInNewIcon fontSize="small" />
                        </ButtonBase> }
                </ScheduleList> }
        </ScheduleSection>
    );
}
