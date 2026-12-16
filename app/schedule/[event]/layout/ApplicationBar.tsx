// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ScheduleSearchBar } from '../search/ScheduleSearchBar';
import { mixColor } from '../lib/scheduleStyles';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../Constants';

/**
 * Simulated clock indicator rendered when global dry-run mode or a personal time offset is active.
 */
interface SimulatedTimeIndicator {
    label: string;
    source: 'dry-run' | 'user';
}

/**
 * Props accepted by the `<ApplicationBar>` component.
 */
interface ApplicationBarProps {
    /**
     * Account menu button rendered beside the search dock from the Server Component layout.
     */
    accountMenu: React.ReactNode;

    /**
     * Configured check-in cadence used as the client-side search index staleness window.
     */
    checkInRateSeconds: number;

    /**
     * Event slug currently viewed by the volunteer.
     */
    eventSlug: string;

    /**
     * Whether the signed-in volunteer has a ticket so "Your ticket" can be searched locally.
     */
    hasTicket: boolean;

    /**
     * Whether live search is active for the current visitor (requires authenticated event access).
     */
    searchEnabled: boolean;

    /**
     * Active simulated clock metadata when global dry-run mode or a per-user override is in effect.
     */
    simulatedTime?: SimulatedTimeIndicator;

    /**
     * Offset in milliseconds between the portal's simulated clock and wall-clock time.
     */
    timeOffsetMs?: number;
}

const SimulatedTimePill = styled('div', {
    shouldForwardProp: prop => prop !== 'source',
})<{ source: 'dry-run' | 'user' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'flex',
        flexShrink: 0,
        gap: theme.spacing(0.75),
        height: kHeaderBarHeightPx,
        paddingInline: theme.spacing(1.5),
        userSelect: 'none',
        whiteSpace: 'nowrap',
        variants: [
            {
                props: { source: 'dry-run' },
                style: {
                    backgroundColor: mixColor(palette.warning.main, 16, palette.m3.dock),
                    color: palette.warning.dark,
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.warning.main, 22, palette.m3.dock),
                        color: palette.warning.light,
                    }),
                },
            },
            {
                props: { source: 'user' },
                style: {
                    backgroundColor: palette.secondary.main,
                    color: palette.secondary.contrastText,
                },
            },
        ],
    };
});

/**
 * Outer M3 Expressive search pill dock and circular account button for the schedule portal.
 */
export function ApplicationBar(props: ApplicationBarProps) {
    const {
        accountMenu, checkInRateSeconds, eventSlug, hasTicket, searchEnabled, simulatedTime,
        timeOffsetMs = 0,
    } = props;

    return (
        <Stack component="header" direction="row" spacing={1.5} sx={{
            alignItems: 'center',
            flexShrink: 0,
            px: { xs: 1.5, md: 0 },
            pt: { xs: 'calc(12px + env(safe-area-inset-top, 0px))', md: 0 },
            viewTransitionName: 'schedule-header',
        }}>
            <ScheduleSearchBar
                checkInRateSeconds={checkInRateSeconds}
                eventSlug={eventSlug}
                hasTicket={hasTicket}
                searchEnabled={searchEnabled}
                timeOffsetMs={timeOffsetMs} />
            { !!simulatedTime &&
                <SimulatedTimePill
                    aria-label={
                        simulatedTime.source === 'dry-run'
                            ? `Dry run simulated time: ${simulatedTime.label}`
                            : `Custom simulated time: ${simulatedTime.label}`
                    }
                    source={simulatedTime.source}>
                    <ScienceOutlinedIcon fontSize="small" />
                    <Typography
                        component="span"
                        variant="caption"
                        sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                            { simulatedTime.source === 'dry-run' && 'Dry run · ' }
                            { simulatedTime.source === 'user' && 'Custom · ' }
                        </Box>
                        {simulatedTime.label}
                    </Typography>
                </SimulatedTimePill> }
            {accountMenu}
        </Stack>
    );
}
