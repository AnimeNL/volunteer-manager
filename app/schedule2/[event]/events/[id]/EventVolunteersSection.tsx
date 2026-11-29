// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useMemo, useState } from 'react';

import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { EventVolunteerShift } from './eventVolunteers';
import { OverflowPillButton } from '../../components/OverflowPillButton';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { getSchedulePath } from '../../lib/navigationTypes';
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
                                muted={shift.state === 'past'}
                                style={shift.teamColour
                                    ? { backgroundColor: shift.teamColour }
                                    : undefined} />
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
                    <OverflowPillButton onClick={() => setExpanded(prev => !prev)}>
                        { expanded
                            ? 'Show fewer'
                            : `Expand schedule (+${window.totalHidden} more)` }
                    </OverflowPillButton>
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

/**
 * Compact 8px circular team colour indicator rendered in the leading slot of volunteer rows.
 */
const TeamDot = styled('span', {
    shouldForwardProp: prop => prop !== 'muted',
})<{ muted: boolean }>(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.primary.main,
    borderRadius: '50%',
    flexShrink: 0,
    height: 8,
    width: 8,

    variants: [
        {
            props: { muted: true },
            style: {
                opacity: 0.45,
            },
        },
    ],
}));
