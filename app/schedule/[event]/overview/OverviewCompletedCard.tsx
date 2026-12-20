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
 * Formats a total duration in minutes into compact badge (`6h 18m`) and prose
 * (`6 hours and 18 minutes`) labels.
 */
function formatContributionDuration(totalMinutes: number) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours === 0)
        return { compact: `${minutes}m`, prose: pluralize(minutes, 'minute') };

    if (minutes === 0)
        return { compact: `${hours}h`, prose: pluralize(hours, 'hour') };

    return {
        compact: `${hours}h ${minutes}m`,
        prose: `${pluralize(hours, 'hour')} and ${pluralize(minutes, 'minute')}`,
    };
}

/**
 * Full-bleed banner card displayed on the schedule overview once a volunteer has completed all of
 * their assigned shifts for the festival, matching the visual grammar of `<NardoAdvice>`.
 */
export function OverviewCompletedCard(props: OverviewCompletedCardProps) {
    const { eventName, firstName, summary } = props;
    const duration = formatContributionDuration(summary.totalMinutes);
    const heading = firstName ? `That’s a wrap, ${firstName}!` : 'That’s a wrap!';

    return (
        <OverviewBanner
            badge={`${pluralize(summary.shiftCount, 'shift')} · ${duration.compact}`}
            badgeSx={{ fontVariantNumeric: 'tabular-nums' }}
            contentPt={7}
            imageSrc="/images/theme/job-completed.jpg">
            <Stack spacing={0.25} sx={{ width: '100%' }}>
                <BannerHeading surface="dark" variant="subtitle2">
                    {heading}
                </BannerHeading>
                <BannerSubtitle surface="dark" variant="body2">
                    Off the clock after {duration.prose}. Enjoy the rest of {eventName}!
                </BannerSubtitle>
            </Stack>
        </OverviewBanner>
    );
}
