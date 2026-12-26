// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useState } from 'react';

import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ResponsiveLabel } from '../../components/ResponsiveLabel';
import { ScheduleListRow, type ScheduleListRowState } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamDot } from '../../components/TeamDot';

/**
 * Serialised display-only volunteer shift entry passed to the client expand toggle.
 */
export interface EventVolunteerRow {
    focused?: boolean;
    href?: string;
    id: number;
    name: string;
    progress?: number;
    shortTime?: string;
    state: ScheduleListRowState;
    teamColour?: string;
    teamColourDark?: string;
    teamName?: string;
    time: string;
}

/**
 * Props accepted by the <EventVolunteersSection> component.
 */
interface EventVolunteersSectionProps {
    allPast: boolean;
    hiddenHint: string;
    shifts: readonly EventVolunteerRow[];
    totalHidden: number;
}

/**
 * Displays scheduled volunteers for an event in a precomputed focused window with a bidirectional
 * "Expand schedule" toggle when more shifts exist.
 */
export function EventVolunteersSection(props: EventVolunteersSectionProps) {
    const { allPast, hiddenHint, shifts, totalHidden } = props;
    const [ expanded, setExpanded ] = useState(false);

    const visible = expanded || totalHidden === 0
        ? shifts
        : shifts.filter(shift => shift.focused);
    const showTeamName = new Set(shifts.map(shift => shift.teamName).filter(Boolean)).size > 1;

    const section = (
        <ScheduleSection muted={allPast} title="Volunteers">
            { visible.map(shift => (
                <ScheduleListRow
                    key={shift.id}
                    badge={
                        showTeamName && shift.teamName ? (
                            <Typography
                                color={shift.state === 'past' ? 'textDisabled' : 'textSecondary'}
                                noWrap
                                sx={{ flexShrink: 1, minWidth: 0 }}
                                variant="caption">
                                · {shift.teamName}
                            </Typography>
                        ) : undefined
                    }
                    chevron={!!shift.href}
                    href={shift.href}
                    leading={
                        <TeamDot
                            colour={shift.teamColour}
                            colourDark={shift.teamColourDark}
                            muted={shift.state === 'past'} />
                    }
                    progress={shift.progress}
                    state={shift.state}
                    title={shift.name}
                    trailing={ <ResponsiveLabel full={shift.time} short={shift.shortTime} /> } />
            )) }
        </ScheduleSection>
    );

    if (totalHidden === 0)
        return section;

    return (
        <Stack spacing={1} useFlexGap>
            {section}
            <Stack
                direction="row"
                spacing={1.5}
                sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Chip
                    clickable
                    color="primary"
                    label={expanded
                        ? 'Show fewer'
                        : `Expand schedule (+${totalHidden} more)`}
                    onClick={() => setExpanded(prev => !prev)}
                    size="small"
                    variant="tonal" />
                { !expanded && !!hiddenHint &&
                    <Typography color="textSecondary" variant="caption">
                        {hiddenHint}
                    </Typography> }
            </Stack>
        </Stack>
    );
}
