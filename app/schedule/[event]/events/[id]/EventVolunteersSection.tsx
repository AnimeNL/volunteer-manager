// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo, useState } from 'react';

import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { EventVolunteerShift } from './eventVolunteers';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamDot } from '../../components/TeamDot';
import { getSchedulePath } from '../../lib/navigationTypes';
import { mixColor } from '../../lib/scheduleStyles';
import { selectEventVolunteerWindow } from './eventVolunteers';

/**
 * Props accepted by the <EventVolunteersSection> component.
 */
interface EventVolunteersSectionProps {
    eventSlug: string;
    shifts: readonly EventVolunteerShift[];
}

/**
 * Formats a compact directional count hint for hidden shifts outside the focused window.
 */
function formatHiddenHint(hiddenEarlier: number, hiddenActive: number, hiddenLater: number): string {
    const parts: string[] = [];
    if (hiddenEarlier > 0)
        parts.push(`↑ ${hiddenEarlier} earlier`);
    if (hiddenActive > 0)
        parts.push(`${hiddenActive} more active`);
    if (hiddenLater > 0)
        parts.push(`↓ ${hiddenLater} later`);

    return parts.join(' · ');
}

/**
 * Displays scheduled volunteers for an event in a focused 10-shift window biased towards active
 * own-team shifts, with a bidirectional "Expand schedule" toggle when more shifts exist.
 */
export function EventVolunteersSection(props: EventVolunteersSectionProps) {
    const { eventSlug, shifts } = props;
    const [ expanded, setExpanded ] = useState(false);

    const window = useMemo(
        () => selectEventVolunteerWindow(shifts, expanded),
        [ expanded, shifts ]);

    if (!shifts.length)
        return null;

    const allPast = shifts.every(shift => shift.state === 'past');
    const hiddenHint = !expanded
        ? formatHiddenHint(window.hiddenEarlier, window.hiddenActive, window.hiddenLater)
        : '';

    return (
        <Stack spacing={1} useFlexGap>
            <ScheduleSection muted={allPast} title="Volunteers">
                { window.visible.map(shift => (
                    <ScheduleListRow
                        key={shift.id}
                        chevron={shift.canViewVolunteer}
                        href={shift.canViewVolunteer
                            ? getSchedulePath(eventSlug, `/volunteers/${shift.userId}`)
                            : undefined}
                        leading={
                            <TeamDot
                                color={shift.teamColour}
                                muted={shift.state === 'past'} />
                        }
                        progress={shift.progress}
                        state={shift.state}
                        title={shift.name}
                        trailing={shift.time} />
                )) }
            </ScheduleSection>
            { window.hasOverflow &&
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Chip
                        clickable
                        label={expanded
                            ? 'Show fewer'
                            : `Expand schedule (+${window.totalHidden} more)`}
                        onClick={() => setExpanded(prev => !prev)}
                        size="small"
                        sx={theme => {
                            const primaryMain = (theme.vars || theme).palette.primary.main;
                            return {
                                bgcolor: mixColor(primaryMain, 14),
                                color: 'primary.main',
                                height: 24,
                                px: 0.625,
                                '&:hover': { bgcolor: mixColor(primaryMain, 22) },
                            };
                        }} />
                    { !!hiddenHint &&
                        <Typography
                            color="textSecondary"
                            sx={{ fontVariantNumeric: 'tabular-nums' }}
                            variant="caption">
                            {hiddenHint}
                        </Typography> }
                </Stack> }
        </Stack>
    );
}
