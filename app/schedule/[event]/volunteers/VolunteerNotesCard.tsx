// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Fragment } from 'react';

import Divider from '@mui/material/Divider';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { VolunteerTeamNote } from './VolunteerDirectory';
import { CollapsibleCard } from '../components/CollapsibleCard';
import { IconBadge } from '../components/IconBadge';
import { Markdown } from '@components/Markdown';
import { TeamLabel } from '../components/TeamDot';
import { pluralize } from '../lib/format';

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
 * Displays team-scoped volunteer notes inside a collapsed-by-default Material Design 3 disclosure
 * card so private notes stay hidden from shoulder-surfing on site. Renders a single-body layout
 * when the viewer sees one team, and team-labelled sections separated by subtle dividers when
 * multiple teams are visible.
 */
export function VolunteerNotesCard(props: VolunteerNotesCardProps) {
    const { action, notes } = props;
    const populatedNotes = notes.filter(entry => !!entry.notes);

    if (!populatedNotes.length && !action)
        return null;

    const showTeamHeaders = notes.length > 1;
    const hasTeamSections = populatedNotes.length > 0 && showTeamHeaders;

    let subtitle: string;
    if (!populatedNotes.length)
        subtitle = 'No notes yet';
    else if (showTeamHeaders)
        subtitle = `Seniors only · ${pluralize(populatedNotes.length, 'team')}`;
    else
        subtitle = 'Seniors only';

    return (
        <CollapsibleCard
            leading={
                <IconBadge size="sm" tone="secondary">
                    <LockOutlinedIcon fontSize="small" />
                </IconBadge>
            }
            subtitle={subtitle}
            title="Private team notes">
            <Stack
                direction="row"
                spacing={1.5}
                sx={{
                    alignItems: populatedNotes.length ? 'flex-start' : 'center',
                    p: 1.5,
                }}>
                <Stack spacing={hasTeamSections ? 1 : 0} sx={{ flex: '1 1 auto', minWidth: 0 }}>
                    { !populatedNotes.length &&
                        <Typography
                            color="textSecondary"
                            sx={{ fontStyle: 'italic' }}
                            variant="body2">
                            No notes have been written yet…
                        </Typography> }
                    { populatedNotes.length > 0 && !showTeamHeaders &&
                        <Markdown content={populatedNotes[0].notes!} variant="body2" /> }
                    { hasTeamSections &&
                        populatedNotes.map((entry, index) => (
                            <Fragment key={entry.teamId}>
                                { index > 0 && <Divider /> }
                                <Stack spacing={0.5}>
                                    <TeamLabel
                                        color={entry.teamColour}
                                        colorDark={entry.teamColourDark}
                                        name={entry.teamName} />
                                    <Markdown content={entry.notes!} variant="body2" />
                                </Stack>
                            </Fragment>
                        )) }
                </Stack>
                {action}
            </Stack>
        </CollapsibleCard>
    );
}
