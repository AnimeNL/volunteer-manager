// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MuiLink from '@mui/material/Link';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { VolunteerShiftDetails as VolunteerShiftDetailsData,
    VolunteerShiftPerson } from '../lib/data/volunteerData';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Maximum number of colleagues shown before collapsing the remainder behind a `+N more` toggle.
 */
const kMaxVisibleColleagues = 5;

/**
 * Props accepted by the `<VolunteerShiftDetails>` component.
 */
interface VolunteerShiftDetailsProps {
    activityId?: number;
    details: VolunteerShiftDetailsData;
    eventSlug: string;
}

/**
 * Renders a single clickable volunteer entry with a team colour dot and optional cross-team label
 * or post-shift end time.
 */
function ShiftPersonRow(props: {
    eventSlug: string;
    person: VolunteerShiftPerson;
    showUntil?: boolean;
}) {
    const { eventSlug, person, showUntil } = props;

    return (
        <Stack direction="row" spacing={1} sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            minWidth: 0,
        }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Box
                    component="span"
                    sx={{
                        bgcolor: person.teamColour ?? 'primary.main',
                        borderRadius: '50%',
                        flexShrink: 0,
                        height: 8,
                        width: 8,
                    }} />
                <MuiLink
                    component={Link}
                    color="textPrimary"
                    href={getSchedulePath(eventSlug, `/volunteers/${person.id}`)}
                    noWrap
                    underline="hover"
                    variant="body2">
                    {person.name}
                </MuiLink>
                { person.isCrossTeam && !!person.teamName &&
                    <Typography
                        color="textSecondary"
                        sx={{ flexShrink: 0 }}
                        variant="caption">
                        {person.teamName}
                    </Typography> }
            </Stack>
            { showUntil && !!person.until &&
                <Typography
                    color="textSecondary"
                    sx={{
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}
                    variant="caption">
                    until {person.until}
                </Typography> }
        </Stack>
    );
}

/**
 * Renders the expanded operational details for a shift: location, high-contrast "View event" CTA,
 * cross-team colleagues (with overflow toggle), and post-shift coverage or minimal relief notice.
 */
export function VolunteerShiftDetails(props: VolunteerShiftDetailsProps) {
    const { activityId, details, eventSlug } = props;
    const { after, colleagues, endTime, location } = details;

    const [ showAllColleagues, setShowAllColleagues ] = useState(false);

    const hasColleagues = colleagues.length > 0;
    const hasAfter = after.length > 0;
    const hasOverflow = colleagues.length > kMaxVisibleColleagues;
    const visibleColleagues = hasOverflow && !showAllColleagues
        ? colleagues.slice(0, kMaxVisibleColleagues)
        : colleagues;

    const primaryLink = activityId !== undefined
        ? { href: getSchedulePath(eventSlug, `/events/${activityId}`), label: 'View event' }
        : location?.id !== undefined
            ? {
                href: getSchedulePath(eventSlug, `/locations/${location.id}`),
                label: 'View location',
              }
            : undefined;

    return (
        <Stack spacing={1.25} sx={{ px: 1.75, pb: 1.75, pt: 0.25 }} useFlexGap>
            {/* Location line + optional Option-C no-relief pill (when solo) + high-contrast CTA */}
            <Stack direction="row" spacing={1} sx={{
                alignItems: 'center',
                justifyContent: 'space-between',
                minWidth: 0,
                px: 0.25,
            }}>
                { location ? (
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                        <PlaceOutlinedIcon
                            sx={{ color: 'primary.main', flexShrink: 0, fontSize: 16 }} />
                        { location.id !== undefined ? (
                            <MuiLink
                                component={Link}
                                color="secondary.contrastText"
                                href={getSchedulePath(eventSlug, `/locations/${location.id}`)}
                                noWrap
                                underline="hover"
                                variant="body2">
                                {location.label}
                            </MuiLink>
                        ) : (
                            <Typography color="secondary.contrastText" noWrap variant="body2">
                                {location.label}
                            </Typography>
                        ) }
                    </Stack>
                ) : (
                    <Typography color="textSecondary" variant="caption">
                        { !hasColleagues ? 'Solo shift' : '' }
                    </Typography>
                ) }

                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    { !hasColleagues && !hasAfter &&
                        <NoReliefPill>
                            <OutlinedFlagIcon sx={{ fontSize: 14 }} />
                            <span>No relief after {endTime}</span>
                        </NoReliefPill> }
                    { !!primaryLink &&
                        <EventCtaPill component={Link} href={primaryLink.href}>
                            <span>{primaryLink.label}</span>
                            <ChevronRightIcon sx={{ fontSize: 16, mr: -0.5 }} />
                        </EventCtaPill> }
                </Stack>
            </Stack>

            {/* People tiles */}
            { (hasColleagues || hasAfter) &&
                <Box sx={{
                    display: 'grid',
                    gap: 1,
                    gridTemplateColumns: hasColleagues && hasAfter
                        ? { xs: '1fr', sm: '1fr 1fr' }
                        : '1fr',
                }}>
                    { hasColleagues &&
                        <PeopleTile>
                            <Stack direction="row" spacing={1} sx={{
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                minWidth: 0,
                            }}>
                                <Typography color="textSecondary" variant="overline">
                                    Working with · {colleagues.length}
                                </Typography>
                                { !hasAfter &&
                                    <Stack direction="row" spacing={0.5} sx={{
                                        alignItems: 'center',
                                        color: 'warning.main',
                                        flexShrink: 0,
                                    }}>
                                        <OutlinedFlagIcon sx={{ fontSize: 14 }} />
                                        <Typography
                                            color="inherit"
                                            sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}
                                            variant="caption">
                                            No relief after {endTime}
                                        </Typography>
                                    </Stack> }
                            </Stack>
                            <Stack spacing={0.5}>
                                { visibleColleagues.map(person => (
                                    <ShiftPersonRow
                                        key={person.id}
                                        eventSlug={eventSlug}
                                        person={person} />
                                )) }
                            </Stack>
                            { hasOverflow &&
                                <Box sx={{ pt: 0.5 }}>
                                    <OverflowButton
                                        onClick={() => setShowAllColleagues(prev => !prev)}>
                                        { showAllColleagues
                                            ? 'Show fewer'
                                            : `+${colleagues.length - kMaxVisibleColleagues} more` }
                                    </OverflowButton>
                                </Box> }
                        </PeopleTile> }

                    { hasAfter &&
                        <PeopleTile>
                            <Stack direction="row" spacing={1} sx={{
                                alignItems: 'center',
                                justifyContent: 'space-between',
                            }}>
                                <Typography color="textSecondary" variant="overline">
                                    After {endTime}
                                </Typography>
                                { !hasColleagues &&
                                    <Typography color="textSecondary" variant="caption">
                                        Solo shift
                                    </Typography> }
                            </Stack>
                            <Stack spacing={0.5}>
                                { after.map(person => (
                                    <ShiftPersonRow
                                        key={person.id}
                                        eventSlug={eventSlug}
                                        person={person}
                                        showUntil />
                                )) }
                            </Stack>
                        </PeopleTile> }
                </Box> }
        </Stack>
    );
}

const PeopleTile = styled(Stack)(({ theme }) => ({
    backgroundColor: (theme.vars || theme).palette.m3.sheet,
    borderRadius: 10,
    gap: theme.spacing(0.75),
    padding: theme.spacing(1.25, 1.5),
}));

const EventCtaPill = styled(MuiLink)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: palette.primary.main,
        borderRadius: kPillBorderRadius,
        color: palette.primary.contrastText,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        gap: theme.spacing(0.25),
        lineHeight: theme.typography.caption.lineHeight,
        padding: theme.spacing(0.375, 1.25),
        textDecoration: 'none',
        transition: theme.transitions.create('opacity', {
            duration: theme.transitions.duration.shorter,
        }),
        whiteSpace: 'nowrap',

        '&:hover': {
            opacity: 0.9,
            textDecoration: 'none',
        },
    };
}) as typeof MuiLink;

const NoReliefPill = styled('span')(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.warning.main, 16),
        borderRadius: kPillBorderRadius,
        color: palette.warning.main,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        gap: theme.spacing(0.5),
        lineHeight: theme.typography.caption.lineHeight,
        padding: theme.spacing(0.375, 1),
        whiteSpace: 'nowrap',
    };
});

const OverflowButton = styled(ButtonBase)(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        alignItems: 'center',
        backgroundColor: mixColor(palette.primary.main, 14),
        borderRadius: kPillBorderRadius,
        color: palette.primary.main,
        display: 'inline-flex',
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        lineHeight: theme.typography.caption.lineHeight,
        padding: theme.spacing(0.25, 1.25),
        transition: theme.transitions.create('background-color', {
            duration: theme.transitions.duration.shorter,
        }),

        '&:hover': {
            backgroundColor: mixColor(palette.primary.main, 22),
        },
    };
});
