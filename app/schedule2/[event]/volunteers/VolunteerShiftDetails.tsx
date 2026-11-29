// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import Box from '@mui/material/Box';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Grid from '@mui/material/Grid';
import MuiLink from '@mui/material/Link';
import OutlinedFlagIcon from '@mui/icons-material/OutlinedFlag';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { VolunteerShiftDetails as VolunteerShiftDetailsData,
    VolunteerShiftPerson } from '../lib/data/volunteerData';
import { OverflowPillButton } from '../components/OverflowPillButton';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

import { kPillBorderRadius } from '../Constants';

/**
 * Maximum number of volunteers shown per tile before collapsing the remainder behind `+N more`.
 */
const kMaxVisiblePeople = 5;
const kMaxVisibleAfterMobile = 3;

/**
 * Props accepted by the `<VolunteerShiftDetails>` component.
 */
interface VolunteerShiftDetailsProps {
    activityId?: number;
    details: VolunteerShiftDetailsData;
    eventSlug: string;
    isSelf: boolean;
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

    const timingLabel = showUntil && person.until
        ? `until ${person.until}`
        : (!showUntil && person.from ? `from ${person.from}` : undefined);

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
            { !!timingLabel &&
                <Typography
                    color="textSecondary"
                    sx={{
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                    }}
                    variant="caption">
                    {timingLabel}
                </Typography> }
        </Stack>
    );
}

/**
 * Renders a list of shift volunteers, collapsing lists longer than `kMaxVisiblePeople` behind an
 * inline `+N more` toggle.
 */
function ShiftPersonList(props: {
    eventSlug: string;
    mobileMaxVisible?: number;
    people: readonly VolunteerShiftPerson[];
    showUntil?: boolean;
}) {
    const { eventSlug, mobileMaxVisible, people, showUntil } = props;
    const [ expanded, setExpanded ] = useState(false);

    const mobileLimit = mobileMaxVisible !== undefined && mobileMaxVisible < kMaxVisiblePeople
        ? mobileMaxVisible
        : kMaxVisiblePeople;
    const hasDesktopOverflow = people.length > kMaxVisiblePeople;
    const hasMobileOverflow = people.length > mobileLimit;
    const visible = !expanded && hasDesktopOverflow
        ? people.slice(0, kMaxVisiblePeople)
        : people;

    return (
        <>
            <Stack spacing={0.5}>
                { visible.map((person, index) => {
                    const row = (
                        <ShiftPersonRow
                            key={person.id}
                            eventSlug={eventSlug}
                            person={person}
                            showUntil={showUntil} />
                    );

                    if (!expanded && index >= mobileLimit) {
                        return (
                            <Box key={person.id} sx={{ display: { xs: 'none', md: 'block' } }}>
                                {row}
                            </Box>
                        );
                    }

                    return row;
                }) }
            </Stack>
            { hasMobileOverflow &&
                <Box sx={!hasDesktopOverflow ? { display: { xs: 'block', md: 'none' }, pt: 0.5 }
                                             : { pt: 0.5 }}>
                    <OverflowPillButton onClick={() => setExpanded(prev => !prev)}>
                        { expanded ? (
                            'Show fewer'
                        ) : hasDesktopOverflow && mobileLimit !== kMaxVisiblePeople ? (
                            <>
                                <Box component="span" sx={{ display: { xs: 'inline', md: 'none' } }}>
                                    +{people.length - mobileLimit} more
                                </Box>
                                <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
                                    +{people.length - kMaxVisiblePeople} more
                                </Box>
                            </>
                        ) : (
                            `+${people.length - mobileLimit} more`
                        ) }
                    </OverflowPillButton>
                </Box> }
        </>
    );
}

/**
 * Renders the expanded operational details for a shift: location, high-contrast "View details" CTA,
 * cross-team colleagues, and post-shift coverage or minimal relief notice.
 */
export function VolunteerShiftDetails(props: VolunteerShiftDetailsProps) {
    const { activityId, details, eventSlug, isSelf } = props;
    const { after, colleagues, location } = details;

    const hasColleagues = colleagues.length > 0;
    const hasAfter = after.length > 0;
    const showSoloLabel = !location && !hasColleagues;
    const showNoReliefPill = !hasColleagues && !hasAfter;
    const showHeaderRow = !!location || showSoloLabel || showNoReliefPill ||
        activityId !== undefined;

    return (
        <Stack spacing={1.5} sx={{ px: 1.5, pb: 1.5, pt: 0.25 }} useFlexGap>
            { showHeaderRow &&
                <Stack direction="row" spacing={1} sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minWidth: 0,
                    px: 0.25,
                }}>
                    { location ? (
                        <Stack direction="row" spacing={0.75}
                               sx={{ alignItems: 'center', minWidth: 0 }}>
                            <PlaceOutlinedIcon
                                fontSize="small"
                                sx={{ color: 'primary.main', flexShrink: 0 }} />
                            { location.id !== undefined ? (
                                <MuiLink
                                    component={Link}
                                    href={getSchedulePath(eventSlug, `/locations/${location.id}`)}
                                    noWrap
                                    sx={{ color: 'secondary.contrastText' }}
                                    underline="hover"
                                    variant="body2">
                                    {location.label}
                                </MuiLink>
                            ) : (
                                <Typography
                                    noWrap
                                    sx={{ color: 'secondary.contrastText' }}
                                    variant="body2">
                                    {location.label}
                                </Typography>
                            ) }
                        </Stack>
                    ) : (
                        showSoloLabel ? (
                            <Typography color="textSecondary" variant="caption">
                                Solo shift
                            </Typography>
                        ) : <Box />
                    ) }

                    <Stack direction="row" spacing={0.75}
                           sx={{ alignItems: 'center', flexShrink: 0 }}>
                        { showNoReliefPill &&
                            <NoReliefPill>
                                <OutlinedFlagIcon fontSize="inherit" />
                                <span>No relief</span>
                            </NoReliefPill> }
                        { activityId !== undefined &&
                            <EventCtaPill
                                component={Link}
                                href={getSchedulePath(eventSlug, `/events/${activityId}`)}>
                                <span>View details</span>
                                <ChevronRightIcon fontSize="small" sx={{ mr: -0.5 }} />
                            </EventCtaPill> }
                    </Stack>
                </Stack> }

            { (hasColleagues || hasAfter) &&
                <Grid container spacing={1.5}>
                    { hasColleagues &&
                        <Grid size={{ xs: 12, md: hasAfter ? 6 : 12 }}>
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
                                            typography: 'caption',
                                        }}>
                                            <OutlinedFlagIcon fontSize="inherit" />
                                            <Typography
                                                color="inherit"
                                                sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}
                                                variant="caption">
                                                No relief
                                            </Typography>
                                        </Stack> }
                                </Stack>
                                <ShiftPersonList eventSlug={eventSlug} people={colleagues} />
                            </PeopleTile>
                        </Grid> }

                    { hasAfter &&
                        <Grid size={{ xs: 12, md: hasColleagues ? 6 : 12 }}>
                            <PeopleTile>
                                <Stack direction="row" spacing={1} sx={{
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                }}>
                                    <Typography color="textSecondary" variant="overline">
                                        {isSelf ? 'After your shift' : 'After this shift'}
                                    </Typography>
                                    { !hasColleagues &&
                                        <Typography color="textSecondary" variant="caption">
                                            Solo shift
                                        </Typography> }
                                </Stack>
                                <ShiftPersonList
                                    eventSlug={eventSlug}
                                    mobileMaxVisible={kMaxVisibleAfterMobile}
                                    people={after}
                                    showUntil />
                            </PeopleTile>
                        </Grid> }
                </Grid> }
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
