// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Fragment } from 'react';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { VolunteerTeamNote } from '../lib/data/volunteerData';
import { IconBadge } from '../components/IconBadge';
import { Markdown } from '@components/Markdown';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by the `<VolunteerNotesCard>` component.
 */
interface VolunteerNotesCardProps {
    /**
     * Optional action rendered in the top-right corner of the card (e.g. an edit trigger).
     */
    action?: React.ReactNode;

    /**
     * Team-scoped notes visible or editable for the volunteer.
     */
    notes: readonly VolunteerTeamNote[];
}

/**
 * Displays team-scoped volunteer notes inside a unified Material Design 3 tonal card. Renders a
 * clean single-body layout when the viewer sees one team, and team-labelled sections separated by
 * subtle dividers when multiple teams are visible.
 */
export function VolunteerNotesCard(props: VolunteerNotesCardProps) {
    const { action, notes } = props;
    const populatedNotes = notes.filter(entry => !!entry.notes);

    if (!populatedNotes.length && !action)
        return null;

    const showTeamHeaders = notes.length > 1;
    const hasTeamSections = populatedNotes.length > 0 && showTeamHeaders;

    return (
        <Stack
            direction="row"
            spacing={1.5}
            sx={{
                alignItems: 'flex-start',
                bgcolor: mixColor(
                    'var(--mui-palette-primary-main)', 14, 'var(--mui-palette-m3-sheet)'),
                borderRadius: 1,
                p: 1.5,
            }}>
            <IconBadge size="sm" tone="secondary">
                <NotesOutlinedIcon fontSize="small" />
            </IconBadge>
            <Stack spacing={hasTeamSections ? 1 : 0} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minWidth: 0,
                }}>
                    <Typography color="primary" component="div" variant="subtitle2">
                        Notes
                    </Typography>
                    {action}
                </Stack>
                { !populatedNotes.length &&
                    <Typography color="textSecondary" variant="body2" sx={{ fontStyle: 'italic' }}>
                        No notes have been written yet
                    </Typography> }
                { populatedNotes.length > 0 && !showTeamHeaders &&
                    <Markdown content={populatedNotes[0].notes!} variant="body2" /> }
                { hasTeamSections &&
                    populatedNotes.map((entry, index) => (
                        <Fragment key={entry.teamId}>
                            { index > 0 && <Divider /> }
                            <Stack spacing={0.5}>
                                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                    <Box
                                        component="span"
                                        sx={{
                                            bgcolor: entry.teamColour,
                                            borderRadius: '50%',
                                            flexShrink: 0,
                                            height: 8,
                                            width: 8,
                                        }} />
                                    <Typography
                                        color="textSecondary"
                                        sx={{ lineHeight: 1.4 }}
                                        variant="overline">
                                        {entry.teamName}
                                    </Typography>
                                </Stack>
                                <Markdown content={entry.notes!} variant="body2" />
                            </Stack>
                        </Fragment>
                    )) }
            </Stack>
        </Stack>
    );
}
