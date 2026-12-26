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

interface OverviewVolunteerRowProps {
    avatar?: string;
    chevron?: boolean;
    href?: string;
    name: string;
    onClick?: () => void;
    showTeam: boolean;
    subtitle: React.ReactNode;
    teamColourDark: string;
    teamColourLight: string;
    teamName: string;
    trailing?: React.ReactNode;
}

/** Shared volunteer list row rendered inside expanded overview cards. */
export function OverviewVolunteerRow(props: OverviewVolunteerRowProps) {
    const { avatar, chevron = true, href, name, onClick, showTeam, subtitle, teamColourDark,
        teamColourLight, teamName, trailing } = props;

    const isStringSubtitle = typeof subtitle === 'string';
    const resolvedSubtitle = showTeam ? (
        <Box component="span" sx={{ display: 'block', whiteSpace: 'normal' }}>
            <Stack
                component="span"
                direction="row"
                spacing={0.75}
                sx={{ alignItems: 'center', display: 'inline-flex', maxWidth: '100%' }}>
                <TeamDot colour={teamColourLight} colourDark={teamColourDark} size={6} />
                <Box
                    component="span"
                    sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {isStringSubtitle ? `${teamName} · ${subtitle}` : teamName}
                </Box>
            </Stack>
            { !isStringSubtitle && subtitle }
        </Box>
    ) : subtitle;

    return (
        <ScheduleListRow
            chevron={chevron}
            href={href}
            leading={ <Avatar src={avatar}>{name}</Avatar> }
            onClick={onClick}
            subtitle={resolvedSubtitle}
            title={name}
            trailing={trailing} />
    );
}

interface OverviewExpandableCardProps {
    collapsedFooter?: React.ReactNode;
    icon: React.ReactNode;
    subtitle: React.ReactNode;
    teams: readonly OverviewTeamSummary[];
    title: React.ReactNode;
    tone?: 'default' | 'error';
    unitLabel?: string;
}

/**
 * Shared expandable M3 overview card with a tonal icon badge, summary subtitle, count pill,
 * optional collapsed footer, and an animated collapsible drawer.
 */
export function OverviewExpandableCard(
    props: React.PropsWithChildren<OverviewExpandableCardProps>)
{
    const { children, collapsedFooter, icon, subtitle, teams, title, tone = 'default',
        unitLabel = 'volunteer' } = props;

    const singleTeam = teams.length === 1 ? teams[0] : undefined;
    const singleTeamLabel = singleTeam
        ? `${singleTeam.name}: ${pluralize(singleTeam.count, unitLabel)}`
        : undefined;
    const totalCount = teams.reduce((sum, team) => sum + team.count, 0);
    const totalLabel = `${pluralize(totalCount, unitLabel)} across ${teams.length} teams`;

    const leading = (
        <IconBadge
            customColor={tone === 'default' && singleTeam
                ? { dark: singleTeam.colourDark, light: singleTeam.colourLight }
                : undefined}
            size="sm"
            tone={tone === 'default' ? 'info' : tone}>
            {icon}
        </IconBadge>
    );

    const trailing = singleTeam ? (
        <TeamChip
            aria-label={singleTeamLabel}
            colour={singleTeam.colourLight}
            colourDark={singleTeam.colourDark}
            label={singleTeam.count}
            title={singleTeamLabel} />
    ) : teams.length > 1 ? (
        <Badge
            aria-label={totalLabel}
            count={totalCount}
            severity={tone === 'error' ? 'error' : 'info'}
            surface={tone === 'error' ? 'errorCard' : 'card'}
            title={totalLabel} />
    ) : undefined;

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
