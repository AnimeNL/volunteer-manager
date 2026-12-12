// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useState } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import MuiLink from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { VolunteerShiftPerson } from './volunteerScheduleData';
import { TeamDot } from '../components/TeamDot';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';

/**
 * Maximum number of volunteers shown per tile before collapsing the remainder behind `+N more`.
 */
const kMaxVisiblePeople = 5;

/**
 * Props accepted by `<ShiftPersonList>`.
 */
interface ShiftPersonListProps {
    eventSlug: string;
    mobileMaxVisible?: number;
    people: readonly VolunteerShiftPerson[];
    showUntil?: boolean;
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
        <PersonRowStack direction="row" spacing={1}>
            <PersonIdentityStack direction="row" spacing={0.75}>
                <TeamDot color={person.teamColour} />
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
                    <PersonTeamLabel color="textSecondary" variant="caption">
                        {person.teamName}
                    </PersonTeamLabel> }
            </PersonIdentityStack>
            { !!timingLabel &&
                <PersonTiming color="textSecondary" variant="caption">
                    {timingLabel}
                </PersonTiming> }
        </PersonRowStack>
    );
}

/**
 * Renders a list of shift volunteers, collapsing lists longer than `kMaxVisiblePeople` behind an
 * inline `+N more` toggle.
 */
export function ShiftPersonList(props: ShiftPersonListProps) {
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
                            <DesktopOnlyRow key={person.id}>
                                {row}
                            </DesktopOnlyRow>
                        );
                    }

                    return row;
                }) }
            </Stack>
            { hasMobileOverflow &&
                <OverflowRow desktopHidden={!hasDesktopOverflow}>
                    <Chip
                        clickable
                        label={
                            <>
                                { expanded && 'Show fewer' }
                                { !expanded && hasDesktopOverflow &&
                                    mobileLimit !== kMaxVisiblePeople &&
                                    <>
                                        <MobileOnlyCount>
                                            +{people.length - mobileLimit} more
                                        </MobileOnlyCount>
                                        <DesktopOnlyCount>
                                            +{people.length - kMaxVisiblePeople} more
                                        </DesktopOnlyCount>
                                    </> }
                                { !expanded &&
                                    (!hasDesktopOverflow || mobileLimit === kMaxVisiblePeople) &&
                                    `+${people.length - mobileLimit} more` }
                            </>
                        }
                        onClick={() => setExpanded(prev => !prev)}
                        size="small"
                        sx={theme => {
                            const primaryMain = (theme.vars || theme).palette.primary.main;
                            return {
                                bgcolor: mixColor(primaryMain, 14),
                                color: 'primary.main',
                                height: 24,
                                px: 0.625,
                                '&:hover': { bgcolor: mixColor(primaryMain, 22) },
                            };
                        }} />
                </OverflowRow> }
        </>
    );
}

const PersonRowStack = styled(Stack)({
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
});

const PersonIdentityStack = styled(Stack)({
    alignItems: 'center',
    minWidth: 0,
});

const PersonTeamLabel = styled(Typography)({
    flexShrink: 0,
});

const PersonTiming = styled(Typography)({
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
});

const DesktopOnlyRow = styled(Box)(({ theme }) => ({
    display: 'none',
    [theme.breakpoints.up('md')]: {
        display: 'block',
    },
}));

const OverflowRow = styled(Box, {
    shouldForwardProp: prop => prop !== 'desktopHidden',
})<{ desktopHidden: boolean }>(({ theme }) => ({
    paddingTop: theme.spacing(0.5),
    variants: [
        {
            props: { desktopHidden: true },
            style: {
                [theme.breakpoints.up('md')]: {
                    display: 'none',
                },
            },
        },
    ],
}));

const MobileOnlyCount = styled('span')(({ theme }) => ({
    [theme.breakpoints.up('md')]: {
        display: 'none',
    },
}));

const DesktopOnlyCount = styled('span')(({ theme }) => ({
    display: 'none',
    [theme.breakpoints.up('md')]: {
        display: 'inline',
    },
}));
