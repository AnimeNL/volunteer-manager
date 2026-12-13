// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import NotListedLocationOutlinedIcon from '@mui/icons-material/NotListedLocationOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes, styled } from '@mui/material/styles';

import type { PendingHelpRequestSummary } from '../help-requests/helpRequestData';
import { IconBadge } from '../components/IconBadge';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { formatShortRelativeTime } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Props accepted by `<OverviewHelpRequestsCard>`.
 */
interface OverviewHelpRequestsCardProps {
    eventSlug: string;
    nowMs: number;
    requests: readonly PendingHelpRequestSummary[];
}

/**
 * Compact error-tinted overview alert card displayed at the top of the schedule overview when one
 * or more volunteering display help requests are awaiting acknowledgement.
 */
export function OverviewHelpRequestsCard(props: OverviewHelpRequestsCardProps) {
    const { eventSlug, nowMs, requests } = props;
    if (!requests.length)
        return null;

    const latest = requests[0];
    const single = requests.length === 1;
    const title = single
        ? `${latest.display} asks for ${latest.targetLabel}`
        : `${requests.length} help requests waiting`;
    const subtitle = single
        ? 'Volunteering display'
        : requests.map(request => `${request.display} (${request.targetLabel})`).join(' · ');

    return (
        <AlertCard>
            <InteractiveSurface
                href={getSchedulePath(eventSlug, '/help-requests')}
                sx={{ px: 1.5, py: 1.25 }}>
                <Stack direction="row" spacing={1.5} sx={{
                    alignItems: 'center',
                    minWidth: 0,
                    width: '100%',
                }}>
                    <Box sx={{ flexShrink: 0, position: 'relative' }}>
                        <IconBadge size="sm" tone="error">
                            <NotListedLocationOutlinedIcon fontSize="small" />
                        </IconBadge>
                        <LiveDot aria-hidden="true" />
                    </Box>

                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                            <Typography
                                color="error"
                                component="span"
                                sx={{ lineHeight: 1.3 }}
                                variant="overline">
                                Help request
                            </Typography>
                            <Typography
                                color="textSecondary"
                                component="span"
                                sx={{ lineHeight: 1.3 }}
                                variant="caption">
                                ·
                            </Typography>
                            <Typography
                                color="textSecondary"
                                component="span"
                                sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 }}
                                variant="caption">
                                {formatShortRelativeTime(latest.receivedMs, nowMs)}
                            </Typography>
                        </Stack>
                        <Typography color="textPrimary" noWrap sx={{ mt: 0.25 }} variant="subtitle2">
                            {title}
                        </Typography>
                        <Typography
                            color="textSecondary"
                            noWrap
                            sx={{ lineHeight: 1.35 }}
                            variant="body2">
                            {subtitle}
                        </Typography>
                    </Box>

                    <ChevronRightIcon fontSize="small" sx={{ color: 'error.main', flexShrink: 0 }} />
                </Stack>
            </InteractiveSurface>
        </AlertCard>
    );
}

const kPulseRing = keyframes({
    '0%': { opacity: 0.75, transform: 'scale(0.95)' },
    '70%': { opacity: 0, transform: 'scale(1.9)' },
    '100%': { opacity: 0, transform: 'scale(1.9)' },
});

const AlertCard = styled(Card)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        backgroundColor: mixColor(palette.error.main, 16, palette.m3.sheet),
        ...theme.applyStyles('dark', {
            backgroundColor: mixColor(palette.error.main, 22, palette.m3.sheet),
        }),
    };
});

const LiveDot = styled('span')(({ theme }) => {
    const errorColor = (theme.vars || theme).palette.error.main;

    return {
        backgroundColor: errorColor,
        borderRadius: '50%',
        height: 8,
        position: 'absolute',
        right: -2,
        top: -2,
        width: 8,
        '&::after': {
            animation: `${kPulseRing} 1.8s cubic-bezier(0.24, 0, 0.38, 1) infinite`,
            backgroundColor: errorColor,
            borderRadius: '50%',
            content: '""',
            inset: 0,
            position: 'absolute',
        },
        '@media (prefers-reduced-motion: reduce)': {
            '&::after': { animation: 'none' },
        },
    };
});
