// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useCallback, useState } from 'react';

import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';

import type { OverviewUnseenShiftsData } from './OverviewUnseenShiftsSelector';
import { OverviewExpandableCard, OverviewVolunteerRow,
    formatVolunteerNames } from './OverviewExpandableCard';
import { ResponsiveConfirmationDialog } from '@components/ResponsiveConfirmationDialog';
import { getSchedulePath } from '../lib/navigationTypes';

import { muteUnseenShiftWarning } from './OverviewUnseenShiftsActions';

type OverviewUnseenVolunteer = OverviewUnseenShiftsData['volunteers'][number];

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

    const handleMute = useCallback(async () => {
        if (!target)
            return { success: false, error: 'No volunteer selected.' };

        return muteUnseenShiftWarning({
            event: eventSlug,
            userId: target.id,
        });
    }, [ eventSlug, target ]);

    if (!volunteers.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const title = volunteers.length === 1
        ? '1 volunteer hasn’t checked their schedule'
        : `${volunteers.length} volunteers haven’t checked their schedule`;
    const names = formatVolunteerNames(volunteers.map(volunteer => volunteer.firstName));

    return (
        <>
            <OverviewExpandableCard
                icon={ <WarningAmberOutlinedIcon fontSize="small" /> }
                subtitle={names}
                teams={teams}
                title={title}
                tone="error">
                { volunteers.map(volunteer => (
                    <Stack key={volunteer.id} direction="row" sx={{ alignItems: 'center' }}>
                        <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                            <OverviewVolunteerRow
                                avatar={volunteer.avatar}
                                chevron={false}
                                href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
                                name={volunteer.name}
                                showTeam={isMultiTeam}
                                subtitle={`${volunteer.shiftName} · ${volunteer.lastSeenLabel}`}
                                teamColourLight={volunteer.teamColourLight}
                                teamName={volunteer.teamName}
                                trailing={`in ${volunteer.minutesUntil}m`} />
                        </Box>
                        <Tooltip title="Mute">
                            <IconButton
                                aria-label={`Mute ${volunteer.firstName}`}
                                onClick={() => setTarget(volunteer)}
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
                )) }
            </OverviewExpandableCard>

            <ResponsiveConfirmationDialog
                action={handleMute}
                confirmColor="error"
                confirmLabel="Mute"
                onClose={() => setTarget(null)}
                open={!!target}
                title={target ? `Mute warning for ${target.firstName}?` : 'Mute warning?'}>
                <Typography color="textSecondary" variant="body2">
                    This will hide the unseen-schedule warning for{' '}
                    <strong>{target?.name}</strong> for everyone (for example, if you have
                    already confirmed with them that they know about their upcoming shift).
                </Typography>
            </ResponsiveConfirmationDialog>
        </>
    );
}
