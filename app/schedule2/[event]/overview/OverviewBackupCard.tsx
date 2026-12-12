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
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import type { OverviewBackupData, OverviewBackupTeamSummary,
    OverviewBackupVolunteer, OverviewUpcomingBackupVolunteer } from './overviewBackup';
import { Avatar } from '@components/Avatar';
import { IconBadge } from '../components/IconBadge';
import { ScheduleListRow } from '../components/ScheduleList';
import { TeamDot } from '../components/TeamDot';
import { getSchedulePath } from '../lib/navigationTypes';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

/**
 * List formatter joining backup volunteer first names as English prose (e.g. "A, B and C").
 */
const kNameFormatter = new Intl.ListFormat('en-GB', {
    style: 'long',
    type: 'conjunction',
});

/**
 * Maximum lead time (in minutes) before the earliest upcoming backup shift to display the compact
 * "Up next" footer strip on the collapsed card.
 */
const kFooterLookaheadMinutes = 60;

/**
 * Threshold (in minutes) at which an ending or starting backup shift is highlighted as imminent.
 */
const kImminentThresholdMinutes = 15;

/**
 * Props accepted by `<OverviewBackupCard>`.
 */
interface OverviewBackupCardProps {
    /**
     * Resolved active and upcoming backup volunteer data.
     */
    data: OverviewBackupData;

    /**
     * Slug of the active event used to build volunteer profile deep-links.
     */
    eventSlug: string;
}

/**
 * Renders the subtitle for an expanded volunteer row, prefixing the team colour dot and name when
 * multiple teams are represented in the card.
 */
function renderVolunteerSubtitle(
    timing: string,
    teamColourLight: string,
    teamName: string,
    showTeam: boolean): React.ReactNode
{
    if (!showTeam)
        return timing;

    return (
        <Stack
            component="span"
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', display: 'inline-flex', maxWidth: '100%' }}>
            <TeamDot color={teamColourLight} size={6} />
            <Box
                component="span"
                sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {teamName} · {timing}
            </Box>
        </Stack>
    );
}

/**
 * Renders a single active backup volunteer row inside the expanded drawer.
 */
function renderActiveRow(
    volunteer: OverviewBackupVolunteer,
    eventSlug: string,
    showTeam: boolean): React.ReactNode
{
    const trailing = volunteer.minutesRemaining <= kImminentThresholdMinutes
        ? <StatusChip label={`${volunteer.minutesRemaining}m left`} size="small" tone="warning" />
        : undefined;

    return (
        <ScheduleListRow
            key={volunteer.id}
            chevron
            href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
            leading={ <Avatar src={volunteer.avatar}>{volunteer.name}</Avatar> }
            subtitle={renderVolunteerSubtitle(
                `Backup until ${volunteer.until}`,
                volunteer.teamColourLight,
                volunteer.teamName,
                showTeam)}
            title={volunteer.name}
            trailing={trailing} />
    );
}

/**
 * Renders a single upcoming backup volunteer row inside the expanded drawer.
 */
function renderUpcomingRow(
    volunteer: OverviewUpcomingBackupVolunteer,
    eventSlug: string,
    showTeam: boolean): React.ReactNode
{
    const trailing = volunteer.minutesUntil <= kImminentThresholdMinutes
        ? <StatusChip label={`in ${volunteer.minutesUntil}m`} size="small" tone="info" />
        : undefined;

    return (
        <ScheduleListRow
            key={`upcoming-${volunteer.id}`}
            chevron
            href={getSchedulePath(eventSlug, `/volunteers/${volunteer.id}`)}
            leading={ <Avatar src={volunteer.avatar}>{volunteer.name}</Avatar> }
            subtitle={renderVolunteerSubtitle(
                `From ${volunteer.from} until ${volunteer.until}`,
                volunteer.teamColourLight,
                volunteer.teamName,
                showTeam)}
            title={volunteer.name}
            trailing={trailing} />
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

    const earliestUpcoming = upcoming[0];
    const hasFooterUpcoming =
        !!earliestUpcoming && earliestUpcoming.minutesUntil <= kFooterLookaheadMinutes;
    const footerUpcoming = hasFooterUpcoming
        ? upcoming.filter(volunteer => volunteer.from === earliestUpcoming.from)
        : [];
    const showFooter = !expanded && footerUpcoming.length > 0;
    const footerImminent =
        showFooter && earliestUpcoming.minutesUntil <= kImminentThresholdMinutes;

    function handleToggle() {
        setExpanded(current => !current);
    }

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

            { showFooter && (
                <>
                    <Divider />
                    <FooterRow onClick={handleToggle}>
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
                            <Box sx={{
                                alignItems: 'center',
                                color: 'text.secondary',
                                display: 'flex',
                                flexShrink: 0,
                                justifyContent: 'center',
                                width: 32,
                            }}>
                                <ArrowForwardIcon fontSize="small" />
                            </Box>
                            <Typography
                                color="textPrimary"
                                noWrap
                                sx={{ flex: '1 1 auto', minWidth: 0 }}
                                variant="body2">
                                {kNameFormatter.format(footerUpcoming.map(v => v.firstName))}
                            </Typography>
                            <Typography
                                color={footerImminent ? 'warning.main' : 'textSecondary'}
                                sx={{
                                    flexShrink: 0,
                                    fontVariantNumeric: 'tabular-nums',
                                    whiteSpace: 'nowrap',
                                }}
                                variant="caption">
                                at {earliestUpcoming.from}
                            </Typography>
                        </Stack>
                    </FooterRow>
                </>
            ) }

            <Collapse id={drawerId} in={expanded} unmountOnExit>
                <Divider />
                { active.map(volunteer => renderActiveRow(volunteer, eventSlug, isMultiTeam)) }

                { upcoming.length > 0 && (
                    <>
                        <Divider />
                        <Typography
                            color="textSecondary"
                            component="div"
                            sx={{ px: 1.5, pt: 1 }}
                            variant="overline">
                            Up next
                        </Typography>
                        { upcoming.map(volunteer =>
                            renderUpcomingRow(volunteer, eventSlug, isMultiTeam)) }
                    </>
                ) }
            </Collapse>
        </Card>
    );
}

/**
 * Compact team-tinted count pill rendered on the right-hand side of the collapsed summary row.
 */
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

const ExpandChevron = styled(KeyboardArrowDownIcon, {
    shouldForwardProp: prop => prop !== 'expanded',
})<{ expanded: boolean }>(({ expanded, theme }) => ({
    color: (theme.vars || theme).palette.text.disabled,
    flexShrink: 0,
    transform: expanded ? 'rotate(180deg)' : 'none',
    transition: theme.transitions.create('transform', {
        duration: theme.transitions.duration.shorter,
    }),

    '@media (prefers-reduced-motion: reduce)': {
        transition: 'none',
    },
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

const StatusChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'tone',
})<{ tone: 'info' | 'warning' }>(({ theme, tone }) => {
    const color = (theme.vars || theme).palette[tone].main;
    return {
        backgroundColor: mixColor(color, 16),
        color,
    };
});
