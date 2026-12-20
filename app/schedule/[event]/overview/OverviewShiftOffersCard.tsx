// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import SwapHorizIcon from '@mui/icons-material/SwapHoriz';

import type { OverviewShiftOffersData } from './OverviewShiftOffersSelector';
import { OverviewExpandableCard, OverviewVolunteerRow } from './OverviewExpandableCard';
import { formatVolunteerNames } from '../lib/format';

/**
 * Props accepted by `<OverviewShiftOffersCard>`.
 */
interface OverviewShiftOffersCardProps {
    data: OverviewShiftOffersData;
    eventSlug: string;
}

/**
 * Displays an expandable warning card on the schedule overview for team leads when volunteers have
 * offered up an assigned future shift for approval. Every row links strictly to the admin
 * schedule requests overview for that team.
 */
export function OverviewShiftOffersCard(props: OverviewShiftOffersCardProps) {
    const { data, eventSlug } = props;
    const { offers, teams } = data;

    if (!offers.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const title = offers.length === 1
        ? '1 shift offer needs review'
        : `${offers.length} shift offers need review`;
    const names = formatVolunteerNames([ ...new Set(offers.map(offer => offer.firstName)) ]);

    return (
        <OverviewExpandableCard
            icon={ <SwapHorizIcon fontSize="small" /> }
            subtitle={names}
            teams={teams}
            title={title}
            tone="error"
            unitLabel="shift offer">
            { offers.map(offer => (
                <OverviewVolunteerRow
                    key={offer.assignmentId}
                    avatar={offer.avatar}
                    href={`/admin/events/${eventSlug}/${offer.teamSlug}/schedule/requests`}
                    name={offer.name}
                    showTeam={isMultiTeam}
                    subtitle={`${offer.shiftName} · ${offer.shiftTimeLabel}`}
                    teamColourLight={offer.teamColourLight}
                    teamName={offer.teamName}
                    trailing="Review" />
            )) }
        </OverviewExpandableCard>
    );
}
