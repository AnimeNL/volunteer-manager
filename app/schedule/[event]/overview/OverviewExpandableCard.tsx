// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';

import { Avatar } from '@components/Avatar';
import { ExpandChevron } from '../components/ScheduleRowPrimitives';
import { IconBadge } from '../components/IconBadge';
import { ScheduleListRow } from '../components/ScheduleList';
import { TeamDot } from '../components/TeamDot';
import { mixColor } from '../lib/scheduleStyles';
import { pluralize } from '../lib/format';

import { kCollapseTimeoutMs } from '../Constants';

/**
 * List formatter joining volunteer first names as English prose (e.g. "A, B and C").
 */
const kNameFormatter = new Intl.ListFormat('en-GB', {
    style: 'long',
    type: 'conjunction',
});

/**
 * Formats an array of volunteer first names as English prose (e.g. "Emma and Lucas").
 */
export function formatVolunteerNames(firstNames: readonly string[]): string {
    return kNameFormatter.format(firstNames);
}

/**
 * Per-team volunteer count summary rendered as right-hand pills in `<OverviewExpandableCard>`.
 */
export interface OverviewTeamSummary {
    colourDark: string;
    colourLight: string;
    count: number;
    name: string;
    slug: string;
}

/**
 * Props accepted by `<OverviewVolunteerRow>`.
 */
interface OverviewVolunteerRowProps {
    avatar?: string;
    chevron?: boolean;
    href: string;
    name: string;
    showTeam: boolean;
    subtitle: string;
    teamColourLight: string;
    teamName: string;
    trailing?: React.ReactNode;
}

/**
 * Shared volunteer list row rendered inside expanded overview cards, with optional team dot prefix
 * when multiple teams are represented.
 */
export function OverviewVolunteerRow(props: OverviewVolunteerRowProps) {
    const {
        avatar,
        chevron = true,
        href,
        name,
        showTeam,
        subtitle,
        teamColourLight,
        teamName,
        trailing,
    } = props;

    const resolvedSubtitle = showTeam
        ? (
            <Stack
                component="span"
                direction="row"
                spacing={0.75}
                sx={{ alignItems: 'center', display: 'inline-flex', maxWidth: '100%' }}>
                <TeamDot color={teamColourLight} size={6} />
                <Box
                    component="span"
                    sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {teamName} · {subtitle}
                </Box>
            </Stack>
        )
        : subtitle;

    return (
        <ScheduleListRow
            chevron={chevron}
            href={href}
            leading={ <Avatar src={avatar}>{name}</Avatar> }
            subtitle={resolvedSubtitle}
            title={name}
            trailing={trailing} />
    );
}

function TeamCountChip(props: { team: OverviewTeamSummary; unitLabel: string }) {
    const { team, unitLabel } = props;
    const label = `${team.name}: ${pluralize(team.count, unitLabel)}`;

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

function TotalCountChip(props: {
    count: number;
    teamCount: number;
    tone: 'default' | 'error' | 'warning';
    unitLabel: string;
}) {
    const { count, teamCount, tone, unitLabel } = props;
    const label = `${pluralize(count, unitLabel)} across ${teamCount} teams`;

    return (
        <Tooltip title={label}>
            <StyledTotalChip
                aria-label={label}
                cardTone={tone}
                label={count}
                size="small" />
        </Tooltip>
    );
}

/**
 * Props accepted by `<OverviewExpandableCard>`.
 */
interface OverviewExpandableCardProps {
    /**
     * Optional footer rendered beneath the header row while the card is collapsed.
     */
    collapsedFooter?: (onToggle: () => void) => React.ReactNode;

    /**
     * Leading icon rendered inside the tonal `<IconBadge>`.
     */
    icon: React.ReactNode;

    /**
     * Concise single-line subtitle displayed beneath `title`.
     */
    subtitle: React.ReactNode;

    /**
     * Per-team count summaries rendered as a single team pill when one team is represented, or
     * combined into a single total count pill across multiple teams.
     */
    teams: readonly OverviewTeamSummary[];

    /**
     * Primary heading of the card.
     */
    title: React.ReactNode;

    /**
     * Surface tone of the card. Defaults to `'default'`.
     */
    tone?: 'default' | 'error' | 'warning';

    /**
     * Singular noun used in team count chip tooltips and aria labels. Defaults to `'volunteer'`.
     */
    unitLabel?: string;
}

/**
 * Shared expandable M3 overview card with a tonal icon badge, concise summary subtitle, count
 * pill, optional collapsed footer, and an animated collapsible drawer.
 */
export function OverviewExpandableCard(
    props: React.PropsWithChildren<OverviewExpandableCardProps>)
{
    const {
        children,
        collapsedFooter,
        icon,
        subtitle,
        teams,
        title,
        tone = 'default',
        unitLabel = 'volunteer',
    } = props;

    const [ expanded, setExpanded ] = useState(false);
    const drawerId = useId();

    const singleTeamColor = tone === 'default' && teams.length === 1
        ? { dark: teams[0].colourDark, light: teams[0].colourLight }
        : undefined;
    const totalCount = teams.reduce((sum, team) => sum + team.count, 0);

    const handleToggle = () => setExpanded(current => !current);

    return (
        <ExpandableCardRoot cardTone={tone}>
            <OverviewToggleRow
                aria-controls={drawerId}
                aria-expanded={expanded}
                onClick={handleToggle}>
                <Stack
                    direction="row"
                    spacing={1.5}
                    sx={{ alignItems: 'center', minWidth: 0, width: '100%' }}>
                    <IconBadge
                        customColor={singleTeamColor}
                        size="sm"
                        tone={tone === 'default' ? 'info' : tone}>
                        {icon}
                    </IconBadge>
                    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                        <Typography color="textPrimary" noWrap variant="subtitle2">
                            {title}
                        </Typography>
                        <Typography color="textSecondary" noWrap variant="body2">
                            {subtitle}
                        </Typography>
                    </Box>
                    { teams.length === 1 &&
                        <TeamCountChip team={teams[0]} unitLabel={unitLabel} /> }
                    { teams.length > 1 &&
                        <TotalCountChip
                            count={totalCount}
                            teamCount={teams.length}
                            tone={tone}
                            unitLabel={unitLabel} /> }
                    <ExpandChevron expanded={expanded} fontSize="small" />
                </Stack>
            </OverviewToggleRow>

            { !!collapsedFooter &&
                <Collapse in={!expanded} timeout={kCollapseTimeoutMs}>
                    {collapsedFooter(handleToggle)}
                </Collapse> }

            <Collapse id={drawerId} in={expanded} timeout={kCollapseTimeoutMs}>
                <Divider />
                {children}
            </Collapse>
        </ExpandableCardRoot>
    );
}

const ExpandableCardRoot = styled(Card, {
    shouldForwardProp: prop => prop !== 'cardTone',
})<{ cardTone: 'default' | 'error' | 'warning' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        variants: [
            {
                props: { cardTone: 'warning' },
                style: {
                    backgroundColor: mixColor(palette.warning.main, 22, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.warning.main, 24, palette.m3.sheet),
                    }),
                },
            },
            {
                props: { cardTone: 'error' },
                style: {
                    backgroundColor: mixColor(palette.error.main, 16, palette.m3.sheet),
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.error.main, 22, palette.m3.sheet),
                    }),
                },
            },
        ],
    };
});

export const OverviewToggleRow = styled(ButtonBase)(({ theme }) => ({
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

const StyledTotalChip = styled(Chip, {
    shouldForwardProp: prop => prop !== 'cardTone',
})<{ cardTone: 'default' | 'error' | 'warning' }>(({ theme }) => {
    const palette = (theme.vars || theme).palette;

    return {
        flexShrink: 0,
        fontVariantNumeric: 'tabular-nums',
        variants: [
            {
                props: { cardTone: 'default' },
                style: {
                    backgroundColor: mixColor(palette.info.main, 14),
                    color: palette.info.main,
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.info.main, 18),
                        color: palette.info.light,
                    }),
                },
            },
            {
                props: { cardTone: 'warning' },
                style: {
                    backgroundColor: mixColor(palette.warning.main, 16),
                    color: palette.warning.dark,
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.warning.main, 20),
                        color: palette.warning.light,
                    }),
                },
            },
            {
                props: { cardTone: 'error' },
                style: {
                    backgroundColor: mixColor(palette.error.main, 16),
                    color: palette.error.main,
                    ...theme.applyStyles('dark', {
                        backgroundColor: mixColor(palette.error.main, 20),
                        color: palette.error.light,
                    }),
                },
            },
        ],
    };
});
