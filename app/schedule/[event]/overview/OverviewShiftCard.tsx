// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import { styled } from '@mui/material/styles';

import type { OverviewShifts } from './overviewShifts';
import { Badge } from '../components/Badge';
import { InteractiveSurface } from '../components/InteractiveSurface';
import { MapLinkButton } from '../components/MapLinkButton';
import { OverviewCardFooterContent, OverviewHeroRow } from './OverviewCardFooterContent';
import { ResponsiveLabel } from '../components/ResponsiveLabel';
import { clampProgress } from '../components/ScheduleRowPrimitives';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

const kRingSizePx = 32;
const kRingRadius = 16;
const kRingCircumference = 2 * Math.PI * kRingRadius;

interface OverviewShiftCardProps {
    eventSlug: string;
    shifts: OverviewShifts;
}

function ShiftRowWithMap(props: {
    children: React.ReactNode;
    eventSlug: string;
    href: string;
    mapLocationId?: number;
    mapSize?: 'medium' | 'small';
    rowVariant: 'active' | 'solo' | 'upcoming';
}) {
    const { children, eventSlug, href, mapLocationId, mapSize = 'medium', rowVariant } = props;

    return (
        <Box sx={{ position: 'relative' }}>
            <ShiftCardRow
                href={href}
                rowVariant={rowVariant}
                surface={rowVariant === 'active' ? 'none' : undefined}>
                {children}
            </ShiftCardRow>
            { mapLocationId !== undefined &&
                <Box sx={{
                    position: 'absolute',
                    right: 34,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 1,
                }}>
                    <MapLinkButton
                        href={getSchedulePath(eventSlug, `/map?location=${mapLocationId}`)}
                        label="Show shift location on map"
                        size={mapSize} />
                </Box> }
        </Box>
    );
}

/**
 * Displays a borderless M3 tonal card showing the volunteer's active shift (with a radial progress
 * ring and live indicator) and/or next upcoming shift.
 */
export function OverviewShiftCard(props: OverviewShiftCardProps) {
    const { eventSlug, shifts: { active, upcoming } } = props;
    if (!active && !upcoming)
        return null;

    const scheduleBasePath = getSchedulePath(eventSlug, '/schedule');

    return (
        <Card sx={{
            bgcolor: mixColor(
                'var(--mui-palette-secondary-main)', 42, 'var(--mui-palette-background-paper)'),
            overflow: 'hidden',
        }}>
            { !!active &&
                <ShiftRowWithMap
                    eventSlug={eventSlug}
                    href={`${scheduleBasePath}?shift=${active.id}`}
                    mapLocationId={active.mapLocationId}
                    rowVariant="active">
                    <OverviewHeroRow
                        label="On shift"
                        leading={ <ProgressRing progress={active.progress} /> }
                        subtitle={active.location}
                        timing={`until ${active.until}`}
                        title={active.title}
                        trailingSpacer={active.mapLocationId !== undefined} />
                </ShiftRowWithMap> }
            { !!upcoming &&
                <ShiftRowWithMap
                    eventSlug={eventSlug}
                    href={`${scheduleBasePath}?shift=${upcoming.id}`}
                    mapLocationId={upcoming.mapLocationId}
                    mapSize={active ? 'small' : 'medium'}
                    rowVariant={active ? 'upcoming' : 'solo'}>
                    { !!active &&
                        <OverviewCardFooterContent
                            chevron
                            timing={
                                <ResponsiveLabel
                                    full={upcoming.startLabel}
                                    short={upcoming.shortStartLabel} />
                            }
                            title={upcoming.title}
                            titleVariant="subtitle2"
                            trailingSpacer={upcoming.mapLocationId !== undefined} /> }
                    { !active &&
                        <OverviewHeroRow
                            label="Next shift"
                            leading={
                                <Box sx={{
                                    alignItems: 'center',
                                    bgcolor: mixColor('var(--mui-palette-primary-main)', 20),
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
                            subtitle={upcoming.location}
                            timing={upcoming.startLabel}
                            title={upcoming.title}
                            trailingSpacer={upcoming.mapLocationId !== undefined} /> }
                </ShiftRowWithMap> }
        </Card>
    );
}

function ProgressRing(props: { progress: number }) {
    const dashOffset = kRingCircumference * (1 - clampProgress(props.progress) / 100);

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
                    cx="18" cy="18" fill="none" r={kRingRadius}
                    stroke={mixColor('var(--mui-palette-primary-main)', 24)} strokeWidth="2.75" />
                <circle
                    cx="18" cy="18" fill="none" r={kRingRadius}
                    stroke="var(--mui-palette-primary-main)"
                    strokeDasharray={kRingCircumference.toFixed(1)}
                    strokeDashoffset={dashOffset.toFixed(1)}
                    strokeLinecap="round" strokeWidth="2.75" />
            </Box>
            <Box sx={{ display: 'inline-flex', position: 'absolute' }}>
                <Badge animation="breathe" severity="primary" variant="dot" />
            </Box>
        </Box>
    );
}

const ShiftCardRow = styled(InteractiveSurface, {
    shouldForwardProp: prop => prop !== 'rowVariant',
})<{ rowVariant: 'active' | 'solo' | 'upcoming' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;
    const gradient = (color: string, start: number, end: number) =>
        `linear-gradient(135deg, ${mixColor(color, start, palette.background.paper)} 0%, ` +
        `${mixColor(color, end, palette.background.paper)} 100%)`;

    return {
        padding: theme.spacing(1.25, 1.5),
        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 8),
        },
        variants: [
            {
                props: { rowVariant: 'active' },
                style: {
                    backgroundImage: gradient(palette.primary.main, 22, 12),
                    padding: theme.spacing(1.75, 1.5),
                    '&:hover': { filter: 'brightness(0.97)' },
                    ...theme.applyStyles('dark', {
                        backgroundImage: gradient(palette.primary.main, 24, 14),
                        '&:hover': { filter: 'brightness(1.05)' },
                    }),
                },
            },
            {
                props: { rowVariant: 'solo' },
                style: {
                    backgroundImage: gradient(palette.secondary.main, 65, 40),
                    padding: theme.spacing(1.5),
                    '&:hover': { filter: 'brightness(0.97)' },
                    ...theme.applyStyles('dark', {
                        '&:hover': { filter: 'brightness(1.05)' },
                    }),
                },
            },
        ],
    };
});
