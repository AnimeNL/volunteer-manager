// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { Fragment, useState } from 'react';

import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';

import type { OverviewUnseenShiftsData } from './OverviewUnseenShiftsSelector';
import { IconBadge } from '../components/IconBadge';
import { OverviewExpandableCard, OverviewVolunteerRow } from './OverviewExpandableCard';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { TeamLabel } from '../components/TeamDot';
import { formatVolunteerNames } from '../lib/format';
import { getSchedulePath } from '../lib/navigationTypes';

import { muteUnseenShiftWarning } from './OverviewUnseenShiftsActions';

type OverviewUnseenVolunteer = OverviewUnseenShiftsData['volunteers'][number];

interface VolunteerTeamGroup {
    teamColourLight: string;
    teamName: string;
    volunteers: OverviewUnseenVolunteer[];
}

function groupVolunteersByTeam(volunteers: readonly OverviewUnseenVolunteer[]): VolunteerTeamGroup[] {
    const groupsByTeam = new Map<string, VolunteerTeamGroup>();

    for (const volunteer of volunteers) {
        const existing = groupsByTeam.get(volunteer.teamName);
        if (existing) {
            existing.volunteers.push(volunteer);
        } else {
            groupsByTeam.set(volunteer.teamName, {
                teamColourLight: volunteer.teamColourLight,
                teamName: volunteer.teamName,
                volunteers: [ volunteer ],
            });
        }
    }

    return [ ...groupsByTeam.values() ].sort(
        (lhs, rhs) => lhs.teamName.localeCompare(rhs.teamName));
}

function UnseenVolunteerRow(props: {
    eventSlug: string;
    onMute: (volunteer: OverviewUnseenVolunteer) => void;
    volunteer: OverviewUnseenVolunteer;
}) {
    const { eventSlug, onMute, volunteer } = props;

    return (
        <Stack direction="row" sx={{ alignItems: 'center' }}>
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <OverviewVolunteerRow
                    avatar={volunteer.avatar}
                    chevron={false}
                    href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                    name={volunteer.name}
                    showTeam={false}
                    subtitle={volunteer.shiftName}
                    teamColourLight={volunteer.teamColourLight}
                    teamName={volunteer.teamName}
                    trailing={`in ${volunteer.minutesUntil}m`} />
            </Box>
            <Tooltip title="Mute">
                <IconButton
                    aria-label={`Mute ${volunteer.firstName}`}
                    onClick={() => onMute(volunteer)}
                    size="small"
                    sx={{
                        bgcolor: 'action.hover',
                        flexShrink: 0,
                        mr: 1.5,
                        '&:hover': { bgcolor: 'action.selected' },
                    }}>
                    <NotificationsOffOutlinedIcon fontSize="small" />
                </IconButton>
            </Tooltip>
        </Stack>
    );
}

/**
 * Props accepted by `<OverviewUnseenShiftsCard>`.
 */
interface OverviewUnseenShiftsCardProps {
    data: OverviewUnseenShiftsData;
    eventSlug: string;
}

/**
 * Displays an expandable warning card on the schedule overview for team leads when volunteers have
 * an upcoming contribution shift within 30 minutes and have not opened the schedule portal
 * recently.
 */
export function OverviewUnseenShiftsCard(props: OverviewUnseenShiftsCardProps) {
    const { data, eventSlug } = props;
    const { teams, volunteers } = data;

    const [ target, setTarget ] = useState<OverviewUnseenVolunteer | null>(null);

    const handleMute = async () => {
        if (!target)
            return { success: false, error: 'No volunteer selected.' };

        return muteUnseenShiftWarning({
            event: eventSlug,
            userId: target.id,
        });
    };

    if (!volunteers.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const names = formatVolunteerNames(volunteers.map(volunteer => volunteer.firstName));
    const subtitle = isMultiTeam ? `${teams.length} teams · ${names}` : names;
    const groupedVolunteers = isMultiTeam ? groupVolunteersByTeam(volunteers) : [];

    return (
        <>
            <OverviewExpandableCard
                icon={ <WarningAmberOutlinedIcon fontSize="small" /> }
                subtitle={subtitle}
                teams={teams}
                title="Haven’t checked schedule"
                tone="error">
                { !isMultiTeam && volunteers.map(volunteer => (
                    <UnseenVolunteerRow
                        key={volunteer.id}
                        eventSlug={eventSlug}
                        onMute={setTarget}
                        volunteer={volunteer} />
                )) }

                { isMultiTeam && groupedVolunteers.map((group, index) => (
                    <Fragment key={group.teamName}>
                        { index > 0 && <Divider /> }
                        <Box sx={{ px: 1.5, pt: 1 }}>
                            <TeamLabel color={group.teamColourLight} name={group.teamName} />
                        </Box>
                        { group.volunteers.map(volunteer => (
                            <UnseenVolunteerRow
                                key={volunteer.id}
                                eventSlug={eventSlug}
                                onMute={setTarget}
                                volunteer={volunteer} />
                        )) }
                    </Fragment>
                )) }
            </OverviewExpandableCard>

            <ResponsiveConfirmationDialog
                action={handleMute}
                confirmColor="error"
                confirmLabel="Mute"
                icon={
                    <IconBadge size="sm" tone="error">
                        <NotificationsOffOutlinedIcon fontSize="small" />
                    </IconBadge>
                }
                onClose={() => setTarget(null)}
                open={!!target}
                title={target ? `Mute warning for ${target.firstName}?` : 'Mute warning?'}>
                <Typography color="textSecondary" variant="body2">
                    This hides the warning for <strong>{target?.name}</strong> for everyone. Only
                    mute it if you’ve confirmed they know about their upcoming shift (and aren’t
                    blissfully napping).
                </Typography>
            </ResponsiveConfirmationDialog>
        </>
    );
}
