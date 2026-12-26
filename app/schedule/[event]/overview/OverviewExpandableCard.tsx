// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';

import type { OverviewTeamSummary } from './overviewTeamSummaries';
import { Avatar } from '@components/Avatar';
import { Badge } from '../components/Badge';
import { CollapsibleCard } from '../components/CollapsibleCard';
import { IconBadge } from '../components/IconBadge';
import { ScheduleListRow } from '../components/ScheduleList';
import { TeamChip } from '../components/ScheduleChips';
import { TeamDot } from '../components/TeamDot';
import { pluralize } from '../lib/format';

/**
 * Props accepted by `<OverviewVolunteerRow>`.
 */
interface OverviewVolunteerRowProps {
    avatar?: string;
    chevron?: boolean;
    href: string;
    name: string;
    showTeam: boolean;
    subtitle: React.ReactNode;
    teamColourDark: string;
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
        teamColourDark,
        teamColourLight,
        teamName,
        trailing,
    } = props;

    const isStringSubtitle = typeof subtitle === 'string';
    const resolvedSubtitle = showTeam
        ? (
            <Box component="span" sx={{ display: 'block', whiteSpace: 'normal' }}>
                <Stack
                    component="span"
                    direction="row"
                    spacing={0.75}
                    sx={{ alignItems: 'center', display: 'inline-flex', maxWidth: '100%' }}>
                    <TeamDot color={teamColourLight} colorDark={teamColourDark} size={6} />
                    <Box
                        component="span"
                        sx={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                        { isStringSubtitle ? `${teamName} · ${subtitle}` : teamName }
                    </Box>
                </Stack>
                { !isStringSubtitle && subtitle }
            </Box>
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

/**
 * Props accepted by `<OverviewExpandableCard>`.
 */
interface OverviewExpandableCardProps {
    /**
     * Optional footer rendered beneath the header row while the card is collapsed.
     */
    collapsedFooter?: React.ReactNode;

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
    tone?: 'default' | 'error';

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

    const singleTeam = teams.length === 1 ? teams[0] : undefined;
    const singleTeamColor = tone === 'default' && singleTeam
        ? { dark: singleTeam.colourDark, light: singleTeam.colourLight }
        : undefined;
    const singleTeamLabel = singleTeam
        ? `${singleTeam.name}: ${pluralize(singleTeam.count, unitLabel)}`
        : undefined;
    const totalCount = teams.reduce((sum, team) => sum + team.count, 0);
    const totalLabel = `${pluralize(totalCount, unitLabel)} across ${teams.length} teams`;

    const leading = (
        <IconBadge
            customColor={singleTeamColor}
            size="sm"
            tone={tone === 'default' ? 'info' : tone}>
            {icon}
        </IconBadge>
    );

    let trailing: React.ReactNode;
    if (singleTeam) {
        trailing = (
            <TeamChip
                aria-label={singleTeamLabel}
                colourDark={singleTeam.colourDark}
                colourLight={singleTeam.colourLight}
                label={singleTeam.count}
                title={singleTeamLabel} />
        );
    } else if (teams.length > 1) {
        trailing = (
            <Badge
                aria-label={totalLabel}
                count={totalCount}
                severity={tone === 'error' ? 'error' : 'info'}
                surface={tone === 'error' ? 'errorCard' : 'card'}
                title={totalLabel} />
        );
    }

    return (
        <CollapsibleCard
            collapsedFooter={collapsedFooter}
            leading={leading}
            subtitle={subtitle}
            surface={tone === 'error' ? 'error' : 'card'}
            title={title}
            trailing={trailing}>
            {children}
        </CollapsibleCard>
    );
}
