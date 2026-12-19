// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Chip from '@mui/material/Chip';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import type { VolunteerTeamSummary } from './VolunteerDirectory';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { TeamDot } from '../components/TeamDot';
import { TooltipIconWrapper } from '@components/TooltipIconWrapper';
import { VolunteerDirectory } from './VolunteerDirectory';
import { VolunteerTeamRoster } from './VolunteerTeamRoster';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import { requireScheduleAccess } from '../lib/access';

/**
 * Formats a concise active-volunteer summary subtitle for a team hub row.
 */
function formatTeamSubtitle(team: VolunteerTeamSummary): string {
    const { activeCount, activeFirstNames, totalCount } = team;
    if (activeCount === 0)
        return pluralize(totalCount, 'volunteer');

    if (activeCount === 1)
        return `${activeFirstNames[0]} on shift`;

    if (activeCount === 2)
        return `${activeFirstNames[0]} and ${activeFirstNames[1]} on shift`;

    return `${activeFirstNames[0]}, ${activeFirstNames[1]} and ${activeCount - 2} more on shift`;
}

/**
 * Renders a segmented team list section with a leading team colour indicator and active count pill.
 */
function renderTeamGroup(
    title: string, teams: VolunteerTeamSummary[], eventSlug: string): React.ReactNode
{
    if (!teams.length)
        return null;

    return (
        <ScheduleSection title={title} variant="segmented">
            { teams.map(team => {
                const activeLabel = pluralize(team.activeCount, 'active volunteer');

                return (
                    <ScheduleListRow
                        key={team.slug}
                        chevron
                        href={getSchedulePath(eventSlug, `/volunteers/teams/${team.slug}`)}
                        leading={ <TeamDot color={team.colour} size={10} /> }
                        subtitle={formatTeamSubtitle(team)}
                        title={team.name}
                        trailing={team.activeCount > 0 ? (
                            <Tooltip title={activeLabel}>
                                <TooltipIconWrapper>
                                    <Chip
                                        aria-label={activeLabel}
                                        color="secondary"
                                        label={team.activeCount} />
                                </TooltipIconWrapper>
                            </Tooltip>
                        ) : undefined} />
                );
            }) }
        </ScheduleSection>
    );
}

/**
 * Volunteers hub page for the schedule portal.
 */
export default async function ScheduleVolunteersPage(
    props: PageProps<'/schedule/[event]/volunteers'>)
{
    const { event: eventSlug } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);
    const { event, eventState, volunteers } = scheduleContext;

    const visibleTeams = (eventState?.volunteers.getTeams() ?? []).filter(team =>
        volunteers.canSeeTeam(team.id) &&
        (eventState?.volunteers.getVolunteers({ teamId: team.id }).length ?? 0) > 0);
    const directory = new VolunteerDirectory(scheduleContext);
    const singleTeam = visibleTeams.length === 1
        ? await directory.getTeamDetail(visibleTeams[0].slug)
        : undefined;
    const teams = visibleTeams.length > 1
        ? await directory.getTeams()
        : [];

    let content: React.ReactNode;
    let description: string;
    if (!visibleTeams.length || (visibleTeams.length === 1 && !singleTeam)) {
        description = 'No volunteers yet';
        content = (
            <EmptyStateCard
                description={`No volunteers have been assigned to ${event.shortName} yet.`} />
        );
    } else if (singleTeam) {
        const total = pluralize(singleTeam.totalCount, 'volunteer');
        description = singleTeam.activeCount > 0
            ? `${singleTeam.activeCount} on shift · ${total}`
            : total;
        content = (
            <VolunteerTeamRoster
                eventSlug={event.slug}
                teamName={singleTeam.name}
                volunteers={singleTeam.volunteers} />
        );
    } else {
        let activeTotal = 0;
        const userTeams: VolunteerTeamSummary[] = [];
        const otherTeams: VolunteerTeamSummary[] = [];

        for (const team of teams) {
            activeTotal += team.activeCount;
            (team.isUserTeam ? userTeams : otherTeams).push(team);
        }

        const teamTotal = pluralize(teams.length, 'team');
        description = activeTotal > 0 ? `${teamTotal} · ${activeTotal} on shift` : teamTotal;

        const userTeamsLabel = userTeams.length === 1 ? 'Your team' : 'Your teams';
        const otherTeamsLabel = userTeams.length > 0 ? 'Other teams' : 'Teams';

        content = (
            <Stack spacing={2} useFlexGap>
                {renderTeamGroup(userTeamsLabel, userTeams, event.slug)}
                {renderTeamGroup(otherTeamsLabel, otherTeams, event.slug)}
            </Stack>
        );
    }

    return (
        <Page
            header={
                <Header
                    description={description}
                    icon={ <GroupOutlinedIcon /> }
                    title="Volunteers" />
            }>
            {content}
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Volunteers', { event: 'event' });
