// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Stack from '@mui/material/Stack';

import type { OverviewCompletedSummary } from './overviewShifts';
import { BannerHeading, BannerSubtitle } from '../components/EventBannerChrome';
import { OverviewBanner } from './OverviewBanner';
import { pluralize } from '../lib/format';

/**
 * Props accepted by the `<OverviewCompletedCard>` component.
 */
interface OverviewCompletedCardProps {
    /**
     * Short display name of the active event (e.g. "AnimeCon 2026").
     */
    eventName: string;

    /**
     * Signed-in volunteer's first name used to personalise the headline.
     */
    firstName?: string;

    /**
     * Completed shift count and total duration for the signed-in volunteer.
     */
    summary: OverviewCompletedSummary;
}

/**
 * Formats a shift count and total minutes into concise prose and badge labels.
 */
function formatContributionSummary(summary: OverviewCompletedSummary) {
    const { shiftCount, totalMinutes } = summary;
    const shiftLabel = pluralize(shiftCount, 'shift');

    if (totalMinutes < 60) {
        return {
            compactDurationLabel: `${totalMinutes} min`,
            durationLabel: pluralize(totalMinutes, 'minute'),
            shiftLabel,
        };
    }

    const hours = Math.round((totalMinutes / 60) * 10) / 10;
    return {
        compactDurationLabel: pluralize(hours, 'hr', 'hrs'),
        durationLabel: pluralize(hours, 'hour'),
        shiftLabel,
    };
}

/**
 * Full-bleed banner card displayed on the schedule overview once a volunteer has completed all of
 * their assigned shifts for the festival, matching the visual grammar of `<NardoAdvice>`.
 */
export function OverviewCompletedCard(props: OverviewCompletedCardProps) {
    const { eventName, firstName, summary } = props;
    const { compactDurationLabel, durationLabel, shiftLabel } = formatContributionSummary(summary);
    const heading = firstName ? `That’s a wrap, ${firstName}!` : 'That’s a wrap!';

    return (
        <OverviewBanner
            badge={`${shiftLabel} · ${compactDurationLabel}`}
            badgeSx={{ fontVariantNumeric: 'tabular-nums' }}
            contentPt={7}
            imageSrc="/images/theme/job-completed.jpg">
            <Stack spacing={0.25} sx={{ width: '100%' }}>
                <BannerHeading surface="dark" variant="subtitle2">
                    {heading}
                </BannerHeading>
                <BannerSubtitle surface="dark" variant="body2">
                    {shiftLabel} and {durationLabel} later, you’re officially off the clock. Go
                    enjoy the rest of {eventName}, you’ve earned it!
                </BannerSubtitle>
            </Stack>
        </OverviewBanner>
    );
}
