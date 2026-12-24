// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import Stack from '@mui/material/Stack';

import { Header } from '../../../components/Header';
import { Page } from '../../../components/Page';
import { VolunteerDirectory } from '../../VolunteerDirectory';
import { VolunteerTeamRoster } from '../../VolunteerTeamRoster';
import { createScheduleMetadataFn } from '../../../lib/generateScheduleMetadata';
import { formatTimeRange, toEventTime } from '../../../lib/programTime';
import { parsePositiveId, pluralize } from '../../../lib/format';
import { requireScheduleAccess } from '../../../lib/access';

/**
 * Team volunteer roster spoke page for the schedule portal.
 */
export default async function ScheduleVolunteerTeamPage(
    props: PageProps<'/schedule/[event]/volunteers/teams/[team]'>)
{
    const [ { event: eventSlug, team: teamSlug }, searchParams ] = await Promise.all([
        props.params,
        props.searchParams,
    ]);
    const scheduleContext = await requireScheduleAccess(eventSlug);
    const team = await new VolunteerDirectory(scheduleContext).getTeamDetail(teamSlug);
    if (!team)
        notFound();

    const swapParam = Array.isArray(searchParams.swap) ? searchParams.swap[0] : searchParams.swap;
    const candidateSwapId = swapParam ? parsePositiveId(swapParam) : undefined;
    let swapAssignmentId: number | undefined;
    let swapBannerText: string | undefined;

    if (candidateSwapId !== undefined && scheduleContext.eventState) {
        const { currentTime, eventState, user } = scheduleContext;
        const teamRecord = eventState.volunteers.getTeam(teamSlug);
        const assignment = eventState.shifts.getAssignment(candidateSwapId);
        const shift = assignment ? eventState.shifts.getShift(assignment.shiftId) : undefined;
        if (teamRecord?.enableShiftSwaps &&
            assignment &&
            shift?.countsContribution &&
            assignment.userId === user.id &&
            assignment.teamId === teamRecord.id &&
            assignment.startMs > currentTime.epochMilliseconds &&
            !assignment.available &&
            assignment.offerRequestedMs === undefined)
        {
            const timeLabel = formatTimeRange(
                toEventTime(assignment.startMs, eventState.timeZone),
                toEventTime(assignment.endMs, eventState.timeZone),
                { includeDay: true });
            swapAssignmentId = assignment.id;
            swapBannerText =
                `Trading ${shift.name} (${timeLabel}) · Pick a teammate to choose their shift.`;
        }
    }

    const total = pluralize(team.totalCount, 'volunteer');
    const description = team.activeCount > 0
        ? `${team.activeCount} on shift · ${total}`
        : total;

    return (
        <Page
            header={
                <Header
                    description={description}
                    icon={ <GroupOutlinedIcon /> }
                    title={team.name} />
            }>
            <Stack spacing={2} useFlexGap>
                { !!swapBannerText &&
                    <Alert severity="info">
                        {swapBannerText}
                    </Alert> }
                <VolunteerTeamRoster
                    eventSlug={scheduleContext.event.slug}
                    swapAssignmentId={swapAssignmentId}
                    teamName={team.name}
                    volunteers={team.volunteers} />
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Volunteers', { event: 'event' });
