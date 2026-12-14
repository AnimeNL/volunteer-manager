// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { OverviewCompletedSummary } from './overviewShifts';
import { BannerHeading, BannerScrim, BannerSubtitle } from '../components/EventBannerChrome';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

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
    const shiftLabel = shiftCount === 1 ? '1 shift' : `${shiftCount} shifts`;

    if (totalMinutes < 60) {
        return {
            compactDurationLabel: `${totalMinutes} min`,
            durationLabel: totalMinutes === 1 ? '1 minute' : `${totalMinutes} minutes`,
            shiftLabel,
        };
    }

    const hours = Math.round((totalMinutes / 60) * 10) / 10;
    return {
        compactDurationLabel: hours === 1 ? '1 hr' : `${hours} hrs`,
        durationLabel: hours === 1 ? '1 hour' : `${hours} hours`,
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
    const heading = firstName ? `That's a wrap, ${firstName}!` : "That's a wrap!";

    return (
        <BannerCard>
            <BannerArtwork
                alt=""
                aria-hidden="true"
                src="/images/theme/job-completed.jpg" />
            <BannerScrim aria-hidden="true" surface="dark" />
            <StatsBadge variant="caption">
                {shiftLabel} · {compactDurationLabel}
            </StatsBadge>
            <Stack
                spacing={0.25}
                sx={{
                    pb: 1.5,
                    pointerEvents: 'none',
                    position: 'relative',
                    pt: 7,
                    px: 1.5,
                    width: '100%',
                }}>
                <BannerHeading surface="dark" variant="subtitle2">
                    {heading}
                </BannerHeading>
                <BannerSubtitle surface="dark" variant="body2">
                    {shiftLabel} and {durationLabel} later, you're officially off the clock. Go
                    enjoy the rest of {eventName} — you've earned it!
                </BannerSubtitle>
            </Stack>
        </BannerCard>
    );
}

const BannerCard = styled(Card)(({ theme }) => ({
    alignItems: 'flex-end',
    display: 'flex',
    minHeight: 148,
    overflow: 'hidden',
    position: 'relative',

    [theme.breakpoints.up('md')]: {
        minHeight: 200,
    },
}));

const BannerArtwork = styled('img')({
    height: '100%',
    inset: 0,
    objectFit: 'cover',
    objectPosition: 'center',
    position: 'absolute',
    width: '100%',
});

const StatsBadge = styled(Typography)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backdropFilter: 'blur(6px)',
        backgroundColor: mixColor(palette.common.black, 68),
        borderRadius: kPillBorderRadius,
        color: palette.common.white,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
        lineHeight: 1.4,
        paddingLeft: theme.spacing(1.25),
        paddingRight: theme.spacing(1.25),
        pointerEvents: 'none',
        position: 'absolute',
        right: theme.spacing(1.25),
        top: theme.spacing(1.25),
    };
});
