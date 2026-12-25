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

import type { VolunteerShiftPerson } from './VolunteerDirectory';
import { TeamDot } from '../components/TeamDot';
import { getSchedulePath } from '../lib/navigationTypes';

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
        <Stack direction="row" spacing={1}
               sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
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
                    <Typography color="textSecondary" sx={{ flexShrink: 0 }} variant="caption">
                        {person.teamName}
                    </Typography> }
            </Stack>
            { !!timingLabel &&
                <Typography
                    color="textSecondary"
                    sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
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
                            <Box key={person.id} sx={{ display: { xs: 'none', md: 'block' } }}>
                                {row}
                            </Box>
                        );
                    }

                    return row;
                }) }
            </Stack>
            { hasMobileOverflow &&
                <Box sx={{ display: hasDesktopOverflow ? undefined : { md: 'none' }, pt: 0.5 }}>
                    <Chip
                        clickable
                        color="primary"
                        label={
                            <>
                                { expanded && 'Show fewer' }
                                { !expanded && hasDesktopOverflow &&
                                    mobileLimit !== kMaxVisiblePeople &&
                                    <>
                                        <Box component="span" sx={{ display: { md: 'none' } }}>
                                            +{people.length - mobileLimit} more
                                        </Box>
                                        <Box
                                            component="span"
                                            sx={{ display: { xs: 'none', md: 'inline' } }}>
                                            +{people.length - kMaxVisiblePeople} more
                                        </Box>
                                    </> }
                                { !expanded &&
                                    (!hasDesktopOverflow || mobileLimit === kMaxVisiblePeople) &&
                                    `+${people.length - mobileLimit} more` }
                            </>
                        }
                        onClick={() => setExpanded(prev => !prev)}
                        size="small"
                        variant="tonal" />
                </Box> }
        </>
    );
}
