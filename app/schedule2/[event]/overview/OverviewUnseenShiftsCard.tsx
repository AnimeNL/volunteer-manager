// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';

import type { OverviewUnseenShiftsData } from './OverviewUnseenShiftsSelector';
import { OverviewExpandableCard, OverviewVolunteerRow,
    formatVolunteerNames } from './OverviewExpandableCard';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Props accepted by `<OverviewUnseenShiftsCard>`.
 */
interface OverviewUnseenShiftsCardProps {
    data: OverviewUnseenShiftsData;
    eventSlug: string;
}

/**
 * Displays an expandable warning card on the schedule overview for team leads when volunteers have
 * an upcoming contribution shift within 30 minutes and have not opened the schedule portal
 * recently.
 */
export function OverviewUnseenShiftsCard(props: OverviewUnseenShiftsCardProps) {
    const { data, eventSlug } = props;
    const { teams, volunteers } = data;

    if (!volunteers.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const title = volunteers.length === 1
        ? '1 volunteer hasn’t checked their schedule'
        : `${volunteers.length} volunteers haven’t checked their schedule`;
    const names = formatVolunteerNames(volunteers.map(volunteer => volunteer.firstName));

    return (
        <OverviewExpandableCard
            icon={ <WarningAmberOutlinedIcon fontSize="small" /> }
            subtitle={names}
            teams={teams}
            title={title}
            tone="warning">
            { volunteers.map(volunteer => (
                <OverviewVolunteerRow
                    key={volunteer.id}
                    avatar={volunteer.avatar}
                    href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                    name={volunteer.name}
                    showTeam={isMultiTeam}
                    subtitle={`${volunteer.shiftName} · ${volunteer.lastSeenLabel}`}
                    teamColourLight={volunteer.teamColourLight}
                    teamName={volunteer.teamName}
                    trailing={`in ${volunteer.minutesUntil}m`} />
            )) }
        </OverviewExpandableCard>
    );
}
