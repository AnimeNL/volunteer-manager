// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';

import type { IncomingShiftSwap } from '../volunteers/ShiftSwapStore';
import { OverviewExpandableCard, OverviewVolunteerRow } from './OverviewExpandableCard';
import { buildOverviewTeamSummaries } from './overviewTeamSummaries';
import { formatVolunteerNames } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';

/**
 * Props accepted by `<OverviewShiftSwapsCard>`.
 */
interface OverviewShiftSwapsCardProps {
    eventSlug: string;
    swaps: readonly IncomingShiftSwap[];
    teams: readonly Parameters<typeof buildOverviewTeamSummaries>[0][number][];
}

/**
 * Displays an expandable Overview card listing incoming pending shift-swap requests sent to the
 * signed-in volunteer so invites do not get buried in chat.
 */
export function OverviewShiftSwapsCard(props: OverviewShiftSwapsCardProps) {
    const { eventSlug, swaps, teams } = props;
    if (!swaps.length)
        return null;

    const counts = new Map<number, number>();
    for (const swap of swaps)
        counts.set(swap.teamId, (counts.get(swap.teamId) ?? 0) + 1);

    const teamSummaries = buildOverviewTeamSummaries(teams, counts);
    const isMultiTeam = teamSummaries.length > 1;
    const title = swaps.length === 1
        ? '1 shift swap request'
        : `${swaps.length} shift swap requests`;
    const names = formatVolunteerNames([ ...new Set(swaps.map(swap => swap.requesterFirstName)) ]);

    return (
        <OverviewExpandableCard
            icon={ <SwapHorizIcon fontSize="small" /> }
            subtitle={names}
            teams={teamSummaries}
            title={title}
            tone="default"
            unitLabel="swap request">
            { swaps.map(swap => (
                <OverviewVolunteerRow
                    key={swap.swapId}
                    avatar={swap.requesterAvatar}
                    href={getSchedulePath(eventSlug, `/schedule/swap/${swap.swapToken}`)}
                    name={swap.requesterName}
                    showTeam={isMultiTeam}
                    subtitle={
                        <Box component="span" sx={{ display: 'block', whiteSpace: 'normal' }}>
                            <Box component="span" sx={{ display: 'block' }}>
                                Give: {swap.targetShiftName} ({swap.targetShiftTime})
                            </Box>
                            <Box component="span" sx={{ display: 'block' }}>
                                Take: {swap.requesterShiftName} ({swap.requesterShiftTime})
                            </Box>
                        </Box>
                    }
                    teamColourDark={swap.teamColourDark}
                    teamColourLight={swap.teamColourLight}
                    teamName={swap.teamName}
                    trailing="Review" />
            )) }
        </OverviewExpandableCard>
    );
}
