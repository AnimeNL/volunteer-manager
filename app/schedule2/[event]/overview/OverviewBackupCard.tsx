// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState } from 'react';

import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import HourglassBottomOutlinedIcon from '@mui/icons-material/HourglassBottomOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { OverviewBackupData, OverviewBackupTeamSummary,
    OverviewBackupVolunteer, OverviewUpcomingBackupVolunteer } from './OverviewBackupSelector';
import { Avatar } from '@components/Avatar';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { IconBadge } from '../components/IconBadge';
import { ScheduleListRow } from '../components/ScheduleList';
import { TeamDot } from '../components/TeamDot';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kCollapseTimeoutMs } from '../Constants';

/**
 * List formatter joining backup volunteer first names as English prose (e.g. "A, B and C").
 */
const kNameFormatter = new Intl.ListFormat('en-GB', {
    style: 'long',
    type: 'conjunction',
});

/**
 * Threshold (in minutes) at which a starting backup shift is highlighted as imminent.
 */
const kImminentThresholdMinutes = 15;

/**
 * Props accepted by `<OverviewBackupCard>`.
 */
interface OverviewBackupCardProps {
    data: OverviewBackupData;
    eventSlug: string;
}

function BackupVolunteerRow(props: {
    eventSlug: string;
    showTeam: boolean;
    timing: string;
    volunteer: OverviewBackupVolunteer;
}) {
    const { eventSlug, showTeam, timing, volunteer } = props;

    const subtitle = showTeam
        ? (
            <Stack
                component="span"
                direction="row"
                spacing={0.75}
                sx={{ alignItems: 'center', display: 'inline-flex', maxWidth: '100%' }}>
                <TeamDot color={volunteer.teamColourLight} size={6} />
                <Box
                    component="span"
                    sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {volunteer.teamName} · {timing}
                </Box>
            </Stack>
        )
        : timing;

    return (
        <ScheduleListRow
            chevron
            href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
            leading={ <Avatar src={volunteer.avatar}>{volunteer.name}</Avatar> }
            subtitle={subtitle}
            title={volunteer.name} />
    );
}

function TeamCountChip(props: { team: OverviewBackupTeamSummary }) {
    const { team } = props;
    const label = `${team.name}: ${pluralize(team.count, 'volunteer')}`;

    return (
        <Tooltip title={label}>
            <StyledTeamChip
                aria-label={label}
                colourDark={team.colourDark}
                colourLight={team.colourLight}
                label={
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                        <TeamDot color="currentColor" size={6} />
                        <span>{team.count}</span>
                    </Stack>
                }
                size="small" />
        </Tooltip>
    );
}

function BackupUpNextFooter(props: {
    onToggle: () => void;
    upcoming: readonly OverviewUpcomingBackupVolunteer[];
}) {
    const { onToggle, upcoming } = props;
    const earliest = upcoming[0];
    const imminent = earliest.minutesUntil <= kImminentThresholdMinutes;

    return (
        <>
            <Divider />
            <FooterRow onClick={onToggle}>
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
                    <FooterIconSlot>
                        <ArrowForwardIcon fontSize="small" />
                    </FooterIconSlot>
                    <Typography
                        color="textPrimary"
                        noWrap
                        sx={{ flex: '1 1 auto', minWidth: 0 }}
                        variant="body2">
                        {kNameFormatter.format(upcoming.map(volunteer => volunteer.firstName))}
                    </Typography>
                    <Typography
                        color={imminent ? 'warning.main' : 'textSecondary'}
                        sx={{
                            flexShrink: 0,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                        }}
                        variant="caption">
                        at {earliest.from}
                    </Typography>
                </Stack>
            </FooterRow>
        </>
    );
}

/**
 * Displays an expandable M3 card on the schedule overview listing volunteers currently available
 * for backup, with right-hand team count pills and a compact "Up next" footer strip when a
 * handover is approaching.
 */
export function OverviewBackupCard(props: OverviewBackupCardProps) {
    const { data, eventSlug } = props;
    const { active, teams, upcoming } = data;

    const [ expanded, setExpanded ] = useState(false);
    const drawerId = useId();

    if (!active.length)
        return null;

    const isMultiTeam = teams.length > 1;
    const singleTeamColor = !isMultiTeam
        ? { dark: teams[0].colourDark, light: teams[0].colourLight }
        : undefined;

    const activeNames = kNameFormatter.format(active.map(volunteer => volunteer.firstName));
    const handleToggle = () => setExpanded(current => !current);

    return (
        <Card>
            <ToggleRow
                aria-controls={drawerId}
                aria-expanded={expanded}
                onClick={handleToggle}>
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
                    <IconBadge customColor={singleTeamColor} size="sm" tone="info">
                        <HourglassBottomOutlinedIcon fontSize="small" />
                    </IconBadge>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Typography color="textPrimary" variant="subtitle2">
                            Available for backup
                        </Typography>
                        <Typography color="textSecondary" noWrap variant="body2">
                            {activeNames}
                        </Typography>
                    </Box>
                    <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ alignItems: 'center', flexShrink: 0 }}>
                        { teams.map(team => <TeamCountChip key={team.slug} team={team} />) }
                    </Stack>
                    <ExpandChevron expanded={expanded} fontSize="small" />
                </Stack>
            </ToggleRow>

            { upcoming.length > 0 &&
                <Collapse in={!expanded} timeout={kCollapseTimeoutMs}>
                    <BackupUpNextFooter onToggle={handleToggle} upcoming={upcoming} />
                </Collapse> }

            <Collapse id={drawerId} in={expanded} timeout={kCollapseTimeoutMs}>
                <Divider />
                { active.map(volunteer => (
                    <BackupVolunteerRow
                        key={volunteer.id}
                        eventSlug={eventSlug}
                        showTeam={isMultiTeam}
                        timing={isMultiTeam ? `until ${volunteer.until}` : `Until ${volunteer.until}`}
                        volunteer={volunteer} />
                )) }

                { upcoming.length > 0 &&
                    <>
                        <Divider />
                        <Typography
                            color="textSecondary"
                            component="div"
                            sx={{ px: 1.5, pt: 1 }}
                            variant="overline">
                            Up next
                        </Typography>
                        { upcoming.map(volunteer => (
                            <BackupVolunteerRow
                                key={`upcoming-${volunteer.id}`}
                                eventSlug={eventSlug}
                                showTeam={isMultiTeam}
                                timing={`${volunteer.from} until ${volunteer.until}`}
                                volunteer={volunteer} />
                        )) }
                    </> }
            </Collapse>
        </Card>
    );
}

const ToggleRow = styled(ButtonBase)(({ theme }) => ({
    display: 'flex',
    padding: theme.spacing(1.25, 1.5),
    textAlign: 'left',
    transition: theme.transitions.create('background-color', {
        duration: theme.transitions.duration.shorter,
    }),
    width: '100%',

    '&:hover': {
        backgroundColor: (theme.vars || theme).palette.action.hover,
    },
}));

const FooterRow = styled(ToggleRow)(({ theme }) => ({
    padding: theme.spacing(1, 1.5),
}));

const FooterIconSlot = styled(Box)(({ theme }) => ({
    alignItems: 'center',
    color: (theme.vars || theme).palette.text.secondary,
    display: 'flex',
    flexShrink: 0,
    justifyContent: 'center',
    width: 32,
}));

const StyledTeamChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'colourDark' && prop !== 'colourLight',
})<{ colourDark: string; colourLight: string }>(({ colourDark, colourLight, theme }) => ({
    backgroundColor: mixColor(colourLight, 14),
    color: colourLight,
    ...theme.applyStyles('dark', {
        backgroundColor: mixColor(colourDark, 16),
        color: colourDark,
    }),
}));
