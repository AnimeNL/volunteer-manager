// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';

import type { ButtonBaseTypeMap, ExtendButtonBase } from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { ResponsiveLabel } from '../components/ResponsiveLabel';
import { ScheduleSearchBar } from '../search/ScheduleSearchBar';
import { mixColor, omitProps } from '../lib/scheduleStyles';

import { kHeaderBarHeightPx, kPillBorderRadius } from '../Constants';

interface SimulatedTimeIndicator {
    href?: string;
    label: string;
    shortLabel?: string;
    source: 'dry-run' | 'user';
}

interface ApplicationBarProps {
    accountMenu: React.ReactNode;
    checkInRateSeconds: number;
    eventSlug: string;
    searchEnabled: boolean;
    simulatedTime?: SimulatedTimeIndicator;
    timeOffsetMs?: number;
}

const SimulatedTimeSurface = styled(ButtonBase, {
    shouldForwardProp: omitProps('interactive', 'source'),
})<{ interactive: boolean; source: 'dry-run' | 'user' }>(({ interactive, source, theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        borderRadius: kPillBorderRadius,
        display: 'flex',
        flexShrink: 0,
        gap: theme.spacing(0.75),
        height: kHeaderBarHeightPx,
        paddingInline: theme.spacing(1.5),
        textDecoration: 'none',
        userSelect: 'none',
        whiteSpace: 'nowrap',
        ...(interactive && {
            cursor: 'pointer',
            transition: theme.transitions.create('background-color', {
                duration: theme.transitions.duration.shorter,
            }),
            '&:focus-visible': { outline: `2px solid ${palette.primary.main}`, outlineOffset: 2 },
        }),
        ...(source === 'dry-run' ? {
            backgroundColor: mixColor(palette.warning.main, 16, palette.m3.dock),
            color: palette.warning.dark,
            ...(interactive && {
                '&:hover': { backgroundColor: mixColor(palette.warning.main, 24, palette.m3.dock) },
            }),
            ...theme.applyStyles('dark', {
                backgroundColor: mixColor(palette.warning.main, 22, palette.m3.dock),
                color: palette.warning.light,
                ...(interactive && {
                    '&:hover': {
                        backgroundColor: mixColor(palette.warning.main, 30, palette.m3.dock),
                    },
                }),
            }),
        } : {
            backgroundColor: palette.secondary.main,
            color: palette.secondary.contrastText,
            ...(interactive && {
                '&:hover': {
                    backgroundColor: mixColor(
                        palette.secondary.contrastText, 8, palette.secondary.main),
                },
            }),
        }),
    };
}) as ExtendButtonBase<ButtonBaseTypeMap<{ interactive: boolean; source: 'dry-run' | 'user' }>>;

/** Outer M3 Expressive search pill dock and circular account button for the schedule portal. */
export function ApplicationBar(props: ApplicationBarProps) {
    const {
        accountMenu, checkInRateSeconds, eventSlug, searchEnabled, simulatedTime,
        timeOffsetMs = 0,
    } = props;

    const simulatedTimeNode = simulatedTime ? (() => {
        const sourceLabel = simulatedTime.source === 'dry-run' ? 'Dry run' : 'Custom';
        const pill = (
            <SimulatedTimeSurface
                aria-label={`${sourceLabel} simulated time: ${simulatedTime.label}`}
                interactive={!!simulatedTime.href}
                source={simulatedTime.source}
                {...(simulatedTime.href
                    ? { component: Link, href: simulatedTime.href }
                    : { component: 'div' })}>
                <ScienceOutlinedIcon fontSize="small" />
                <Typography component="span" sx={{ fontWeight: 600 }} variant="caption">
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                        {sourceLabel} ·{' '}
                    </Box>
                    <ResponsiveLabel
                        full={simulatedTime.label}
                        short={simulatedTime.shortLabel} />
                </Typography>
                { !!simulatedTime.href &&
                    <TuneOutlinedIcon sx={{
                        display: { xs: 'none', sm: 'inline-flex' },
                        fontSize: 15,
                        opacity: 0.8,
                    }} /> }
            </SimulatedTimeSurface>
        );
        return simulatedTime.href
            ? <Tooltip title="Adjust simulated time in Settings">{pill}</Tooltip>
            : pill;
    })() : null;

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
                searchEnabled={searchEnabled}
                timeOffsetMs={timeOffsetMs} />
            {simulatedTimeNode}
            {accountMenu}
        </Stack>
    );
}
