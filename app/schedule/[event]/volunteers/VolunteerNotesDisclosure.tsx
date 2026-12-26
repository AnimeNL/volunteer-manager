// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import dynamic from 'next/dynamic';
import { useId, useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { TeamMarkdownField } from '../components/TeamMarkdownDialog';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { FilterChip } from '../components/ScheduleChips';
import { TeamDot, TeamLabel } from '../components/TeamDot';
import { mixColor, mutedRowSurface } from '../lib/scheduleStyles';

import { kCardBorderRadiusPx, kCollapseTimeoutMs, kPillBorderRadius } from '../Constants';

import { updateVolunteerNotesAction } from './VolunteerNotesActions';

const TeamMarkdownDialog = dynamic(
    () => import('../components/TeamMarkdownDialog').then(m => m.TeamMarkdownDialog),
    { ssr: false },
);

/**
 * Single pre-rendered team note entry passed from `<VolunteerNotesCard>` to
 * `<VolunteerNotesDisclosure>`.
 */
export interface VolunteerNoteItem {
    content: React.ReactNode;
    teamColour: string;
    teamColourDark: string;
    teamId: number;
    teamName: string;
}

/**
 * Props accepted by `<VolunteerNotesDisclosure>`.
 */
interface VolunteerNotesDisclosureProps {
    editableFields: readonly TeamMarkdownField[];
    entries: readonly VolunteerNoteItem[];
    eventSlug: string;
    showTeamName: boolean;
    userId?: number;
    volunteerName: string;
}

/**
 * Compact, recessed Material Design 3 disclosure pill for private team notes. Empty notes open
 * the editor in a single tap; populated notes stay collapsed by default and reveal a single team's
 * note at a time using inline `<FilterChip>` tabs when multiple teams are present.
 */
export function VolunteerNotesDisclosure(props: VolunteerNotesDisclosureProps) {
    const { editableFields, entries, eventSlug, showTeamName, userId, volunteerName } = props;

    const [ expanded, setExpanded ] = useState(false);
    const [ selectedTeamId, setSelectedTeamId ] = useState<number | undefined>(undefined);
    const [ hasOpenedEditor, setHasOpenedEditor ] = useState(false);
    const [ editorOpen, setEditorOpen ] = useState(false);
    const drawerId = useId();

    const canEdit = editableFields.length > 0 && userId !== undefined;
    const activeEntry = entries.find(entry => entry.teamId === selectedTeamId) ?? entries[0];

    function handleOpenEditor() {
        setHasOpenedEditor(true);
        setEditorOpen(true);
    }

    const editorDialog = canEdit && hasOpenedEditor ? (
        <TeamMarkdownDialog
            description="Visible to team leads. Markdown works; leave blank to clear."
            fields={editableFields}
            onClose={() => setEditorOpen(false)}
            onSave={changes => updateVolunteerNotesAction({
                event: eventSlug,
                updates: changes.map(({ key, value }) => ({ notes: value, team: key })),
                userId,
            })}
            open={editorOpen}
            successToast={{ key: `volunteer-notes-${userId}`, message: 'Private notes saved' }}
            title={`Notes for ${volunteerName}`} />
    ) : null;

    if (!entries.length) {
        if (!canEdit)
            return null;

        return (
            <>
                <ToggleRow
                    aria-label="Add private team notes"
                    onClick={handleOpenEditor}
                    sx={{
                        bgcolor: mixColor(
                            'var(--mui-palette-text-primary)',
                            4.5,
                            'var(--mui-palette-m3-sheet)'),
                        borderRadius: `${kPillBorderRadius}px`,
                    }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <LockOutlinedIcon
                            fontSize="small"
                            sx={{ color: 'text.secondary', flexShrink: 0 }} />
                        <Typography
                            color="textSecondary"
                            noWrap
                            sx={{ fontWeight: 500 }}
                            variant="body2">
                            Private notes
                            <Box component="span" sx={{ color: 'text.disabled', fontWeight: 400 }}>
                                {' · None yet'}
                            </Box>
                        </Typography>
                    </Stack>
                    <Chip
                        color="primary"
                        component="span"
                        icon={ <AddIcon /> }
                        label="Add"
                        sx={{ flexShrink: 0 }}
                        variant="tonal" />
                </ToggleRow>
                {editorDialog}
            </>
        );
    }

    const editButton = canEdit ? (
        <Chip
            aria-label="Edit notes"
            clickable
            color="primary"
            icon={ <EditOutlinedIcon /> }
            label="Edit"
            onClick={handleOpenEditor}
            sx={{ flexShrink: 0, my: -0.25 }}
            variant="tonal" />
    ) : null;

    return (
        <>
            <NotesContainer expanded={expanded}>
                <ToggleRow
                    aria-controls={expanded ? drawerId : undefined}
                    aria-expanded={expanded}
                    onClick={() => setExpanded(current => !current)}>
                    <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'center', flex: '1 1 auto', minWidth: 0 }}>
                        <LockOutlinedIcon
                            fontSize="small"
                            sx={{ color: 'text.secondary', flexShrink: 0 }} />
                        <Typography
                            color="textPrimary"
                            noWrap
                            sx={{ fontWeight: 600 }}
                            variant="body2">
                            Private notes
                            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                                {' · Seniors'}
                            </Box>
                        </Typography>
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                            { entries.map(entry => (
                                <TeamDot
                                    key={entry.teamId}
                                    colour={entry.teamColour}
                                    colourDark={entry.teamColourDark}
                                    size={6} />
                            )) }
                        </Stack>
                        { entries.length > 1 &&
                            <Typography color="textSecondary" variant="caption">
                                {entries.length}
                            </Typography> }
                        <ExpandChevron expanded={expanded} fontSize="small" />
                    </Stack>
                </ToggleRow>

                <Collapse id={drawerId} in={expanded} mountOnEnter timeout={kCollapseTimeoutMs}>
                    <Divider />
                    <Stack spacing={1.25} sx={{ px: 2, py: 1.25 }}>
                        { entries.length > 1 &&
                            <>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Stack direction="row" spacing={0.75} sx={{
                                        flex: '1 1 auto',
                                        minWidth: 0,
                                        overflowX: 'auto',
                                        scrollbarWidth: 'none',
                                        '&::-webkit-scrollbar': { display: 'none' },
                                    }}>
                                        { entries.map(entry => (
                                            <FilterChip
                                                key={entry.teamId}
                                                active={entry.teamId === activeEntry.teamId}
                                                colour={entry.teamColour}
                                                colourDark={entry.teamColourDark}
                                                label={entry.teamName}
                                                onClick={() => setSelectedTeamId(entry.teamId)} />
                                        )) }
                                    </Stack>
                                    {editButton}
                                </Stack>
                                {activeEntry.content}
                            </> }
                        { entries.length === 1 && showTeamName &&
                            <>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                                    <TeamLabel
                                        colour={activeEntry.teamColour}
                                        colourDark={activeEntry.teamColourDark}
                                        name={activeEntry.teamName} />
                                    {editButton}
                                </Stack>
                                {activeEntry.content}
                            </> }
                        { entries.length === 1 && !showTeamName &&
                            <Stack
                                direction="row"
                                spacing={1.5}
                                sx={{ alignItems: 'center' }}>
                                <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                                    {activeEntry.content}
                                </Box>
                                {editButton}
                            </Stack> }
                    </Stack>
                </Collapse>
            </NotesContainer>
            {editorDialog}
        </>
    );
}

const NotesContainer = styled(Box, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ theme }) => ({
    backgroundColor: mutedRowSurface(theme),
    borderRadius: 20,
    overflow: 'hidden',
    transition: theme.transitions.create('border-radius', {
        duration: kCollapseTimeoutMs,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
    }),
    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
    variants: [
        {
            props: { expanded: true },
            style: {
                borderRadius: kCardBorderRadiusPx,
            },
        },
    ],
}));

const ToggleRow = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        display: 'flex',
        gap: theme.spacing(1.5),
        justifyContent: 'space-between',
        minHeight: 40,
        padding: theme.spacing(1, 2),
        textAlign: 'left',
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),
        width: '100%',

        '&:hover': {
            backgroundColor: mixColor(palette.text.primary, 8, palette.m3.sheet),
        },
    };
});
