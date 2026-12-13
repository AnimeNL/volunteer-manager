// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes, styled, useTheme } from '@mui/material/styles';

import type { OverviewShifts } from './overviewShifts';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { MapLinkButton } from '../components/MapLinkButton';
import { OverviewCardFooterContent } from './OverviewCardFooterContent';
import { clampProgress } from '../components/ScheduleRowPrimitives';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Dimensions for the 32px radial progress ring rendered for the active shift.
 */
const kRingSizePx = 32;
const kRingRadius = 16;
const kRingCircumference = 2 * Math.PI * kRingRadius;

/**
 * Props accepted by the `<OverviewShiftCard>` component.
 */
interface OverviewShiftCardProps {
    /**
     * Slug of the active event used to build schedule deep-links.
     */
    eventSlug: string;

    /**
     * Current active and/or next upcoming shift for the signed-in volunteer.
     */
    shifts: OverviewShifts;
}

/**
 * Shared hero row layout used by both the active shift row and the standalone upcoming shift card.
 */
function ShiftHeroRow(props: {
    label: string;
    leading: React.ReactNode;
    location?: string;
    timing: string;
    title: string;
    trailingSpacer?: boolean;
}) {
    const { label, leading, location, timing, title, trailingSpacer = false } = props;

    return (
        <Stack direction="row" spacing={1.5}
               sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
            {leading}
            <Box sx={{ flex: '1 1 auto', minWidth: 0, pr: trailingSpacer ? 4.5 : 0 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                    <Typography
                        color="primary"
                        component="span"
                        sx={{ lineHeight: 1.3 }}
                        variant="overline">
                        {label}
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
                        sx={{
                            fontVariantNumeric: 'tabular-nums',
                            lineHeight: 1.3,
                        }}
                        variant="caption">
                        {timing}
                    </Typography>
                </Stack>
                <Typography
                    color="textPrimary"
                    noWrap
                    sx={{ mt: 0.25 }}
                    variant="subtitle2">
                    {title}
                </Typography>
                { location && (
                    <Typography
                        color="textSecondary"
                        component="div"
                        noWrap
                        sx={{ lineHeight: 1.35 }}
                        variant="body2">
                        {location}
                    </Typography>
                ) }
            </Box>
            <ChevronRightIcon fontSize="small" sx={{ color: 'primary.main', flexShrink: 0 }} />
        </Stack>
    );
}

/**
 * Displays a borderless M3 tonal card showing the volunteer's active shift (with a radial progress
 * ring and live indicator) and/or next upcoming shift. Each row links directly to the volunteer's
 * schedule page and expands the corresponding shift.
 */
export function OverviewShiftCard(props: OverviewShiftCardProps) {
    const { eventSlug, shifts } = props;
    const { active, upcoming } = shifts;
    const theme = useTheme();
    const palette = (theme.vars || theme).palette;

    if (!active && !upcoming)
        return null;

    const scheduleBasePath = getSchedulePath(eventSlug, '/schedule');

    return (
        <Card sx={{
            bgcolor: mixColor(palette.secondary.main, 42, palette.background.paper),
            overflow: 'hidden',
        }}>
            { !!active &&
                <ShiftRowHost>
                    <ActiveShiftRow href={`${scheduleBasePath}?shift=${active.id}`} surface="none">
                        <ShiftHeroRow
                            label="On shift"
                            leading={ <ProgressRing progress={active.progress} /> }
                            location={active.location}
                            timing={`until ${active.until}`}
                            title={active.title}
                            trailingSpacer={active.mapLocationId !== undefined} />
                    </ActiveShiftRow>
                    { active.mapLocationId !== undefined &&
                        <MapButtonSlot>
                            <MapLinkButton
                                href={getSchedulePath(
                                    eventSlug, `/map?location=${active.mapLocationId}`)}
                                label="Show shift location on map" />
                        </MapButtonSlot> }
                </ShiftRowHost> }
            { !!upcoming &&
                <ShiftRowHost>
                    <UpcomingShiftRow
                        href={`${scheduleBasePath}?shift=${upcoming.id}`}
                        solo={!active}>
                        { !!active &&
                            <OverviewCardFooterContent
                                chevron
                                timing={upcoming.startLabel}
                                title={upcoming.title}
                                titleVariant="subtitle2"
                                trailingSpacer={upcoming.mapLocationId !== undefined} /> }
                        { !active &&
                            <ShiftHeroRow
                                label="Next shift"
                                leading={
                                    <Box sx={{
                                        alignItems: 'center',
                                        bgcolor: mixColor(palette.primary.main, 20),
                                        borderRadius: '50%',
                                        color: 'primary.main',
                                        display: 'flex',
                                        flexShrink: 0,
                                        height: kRingSizePx,
                                        justifyContent: 'center',
                                        width: kRingSizePx,
                                    }}>
                                        <ArrowForwardIcon fontSize="small" />
                                    </Box>
                                }
                                location={upcoming.location}
                                timing={upcoming.startLabel}
                                title={upcoming.title}
                                trailingSpacer={upcoming.mapLocationId !== undefined} /> }
                    </UpcomingShiftRow>
                    { upcoming.mapLocationId !== undefined &&
                        <MapButtonSlot compact={!!active}>
                            <MapLinkButton
                                href={getSchedulePath(
                                    eventSlug, `/map?location=${upcoming.mapLocationId}`)}
                                label="Show shift location on map"
                                size={active ? 'small' : 'medium'} />
                        </MapButtonSlot> }
                </ShiftRowHost> }
        </Card>
    );
}

/**
 * Radial progress ring with a subtle pulsing live indicator at its centre.
 */
function ProgressRing(props: { progress: number }) {
    const theme = useTheme();
    const palette = (theme.vars || theme).palette;
    const clamped = clampProgress(props.progress);
    const dashOffset = kRingCircumference * (1 - clamped / 100);

    return (
        <Box
            aria-hidden="true"
            sx={{
                alignItems: 'center',
                display: 'flex',
                flexShrink: 0,
                height: kRingSizePx,
                justifyContent: 'center',
                position: 'relative',
                width: kRingSizePx,
            }}>
            <Box
                component="svg"
                viewBox="0 0 36 36"
                sx={{ height: '100%', transform: 'rotate(-90deg)', width: '100%' }}>
                <circle
                    cx="18"
                    cy="18"
                    fill="none"
                    r={kRingRadius}
                    stroke={mixColor(palette.primary.main, 24)}
                    strokeWidth="2.75" />
                <circle
                    cx="18"
                    cy="18"
                    fill="none"
                    r={kRingRadius}
                    stroke={palette.primary.main}
                    strokeDasharray={kRingCircumference.toFixed(1)}
                    strokeDashoffset={dashOffset.toFixed(1)}
                    strokeLinecap="round"
                    strokeWidth="2.75" />
            </Box>
            <LiveDot />
        </Box>
    );
}

const kPulseDot = keyframes`
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.45; transform: scale(0.82); }
`;

const ActiveShiftRow = styled(InteractiveSurface)(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const lightStart = mixColor(palette.primary.main, 22, palette.background.paper);
    const lightEnd = mixColor(palette.primary.main, 12, palette.background.paper);
    const darkStart = mixColor(palette.primary.main, 24, palette.background.paper);
    const darkEnd = mixColor(palette.primary.main, 14, palette.background.paper);

    return {
        backgroundImage: `linear-gradient(135deg, ${lightStart} 0%, ${lightEnd} 100%)`,
        padding: theme.spacing(1.75, 1.5),

        '&:hover': {
            filter: 'brightness(0.97)',
        },

        ...theme.applyStyles('dark', {
            backgroundImage: `linear-gradient(135deg, ${darkStart} 0%, ${darkEnd} 100%)`,

            '&:hover': {
                filter: 'brightness(1.05)',
            },
        }),
    };
});

const UpcomingShiftRow = styled(InteractiveSurface, {
    shouldForwardProp: prop => prop !== 'solo',
})<{ solo: boolean }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const soloStart = mixColor(palette.secondary.main, 65, palette.background.paper);
    const soloEnd = mixColor(palette.secondary.main, 40, palette.background.paper);

    return {
        padding: theme.spacing(1.25, 1.5),

        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 8),
        },

        variants: [
            {
                props: { solo: true },
                style: {
                    backgroundImage: `linear-gradient(135deg, ${soloStart} 0%, ${soloEnd} 100%)`,
                    padding: theme.spacing(1.5),

                    '&:hover': {
                        filter: 'brightness(0.97)',
                    },

                    ...theme.applyStyles('dark', {
                        '&:hover': {
                            filter: 'brightness(1.05)',
                        },
                    }),
                },
            },
        ],
    };
});

const LiveDot = styled('span')(({ theme }) => ({
    animation: `${kPulseDot} 2.2s ease-in-out infinite`,
    backgroundColor: (theme.vars || theme).palette.primary.main,
    borderRadius: '50%',
    height: 8,
    position: 'absolute',
    width: 8,

    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
    },
}));

const ShiftRowHost = styled(Box)({
    position: 'relative',
});

const MapButtonSlot = styled(Box, {
    shouldForwardProp: prop => prop !== 'compact',
})<{ compact?: boolean }>({
    position: 'absolute',
    right: 34,
    top: '50%',
    transform: 'translateY(-50%)',
    zIndex: 1,

    variants: [
        {
            props: { compact: true },
            style: {
                right: 30,
            },
        },
    ],
});
