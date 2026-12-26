// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { ProgrammeSession } from './programmeData';
import { AdultsOnlyStatusBadge, FavouriteStatusIcon, HiddenStatusIcon, TicketedStatusIcon }
    from '../components/ScheduleRowPrimitives';
import { ScheduleListRow } from '../components/ScheduleList';
import { getSchedulePath } from '../lib/navigationTypes';

/** Props accepted by `<ChronologicalProgramRow>`. */
interface ChronologicalProgramRowProps {
    eventSlug: string;
    session: ProgrammeSession;
}

/**
 * Chronological programme row displaying stacked `tabular-nums` start/end times on the left and
 * delegating surface, stripe, status, and progress styling to `<ScheduleListRow>`.
 */
export function ChronologicalProgramRow(props: ChronologicalProgramRowProps) {
    const { eventSlug, session } = props;
    const isPast = session.state === 'past';
    const isActive = session.state === 'active';
    const timeSx = {
        lineHeight: 1.25,
        ...(isPast && { textDecoration: 'line-through' }),
    };

    return (
        <ScheduleListRow
            chevron
            href={getSchedulePath(eventSlug, `/events/${session.activityId}`)}
            leading={
                <Stack sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', minWidth: 44 }}>
                    <Typography
                        color={isPast ? 'textDisabled' : (isActive ? 'primary' : 'textPrimary')}
                        sx={{ ...timeSx, fontWeight: 600 }}
                        variant="body2">
                        {session.startTime}
                    </Typography>
                    <Typography
                        color={isPast ? 'textDisabled' : 'textSecondary'}
                        sx={timeSx}
                        variant="caption">
                        {session.endTime}
                    </Typography>
                </Stack>
            }
            progress={session.progress}
            state={session.state}
            striped={session.hidden}
            subtitle={session.locationLabel || undefined}
            title={session.title}
            trailingAdornment={
                <>
                    { session.hidden && <HiddenStatusIcon state={session.state} /> }
                    { session.favourited && <FavouriteStatusIcon state={session.state} /> }
                    { session.adultsOnly && <AdultsOnlyStatusBadge state={session.state} /> }
                    { session.ticketed && <TicketedStatusIcon state={session.state} /> }
                    { !!session.ongoing &&
                        <Chip
                            color="secondary"
                            label="All-day"
                            size="small"
                            sx={isPast ? { opacity: 0.55 } : undefined}
                            variant="tonal" /> }
                </>
            } />
    );
}
