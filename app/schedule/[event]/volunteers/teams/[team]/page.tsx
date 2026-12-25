// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import Stack from '@mui/material/Stack';

import { Header } from '../../../components/Header';
import { Page } from '../../../components/Page';
import { VolunteerDirectory } from '../../VolunteerDirectory';
import { VolunteerSwapRoster } from '../../VolunteerSwapRoster';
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
    const directory = new VolunteerDirectory(scheduleContext);
    const team = directory.getTeamDetail(teamSlug);
    if (!team)
        notFound();

    const swapParam = Array.isArray(searchParams.swap) ? searchParams.swap[0] : searchParams.swap;
    const candidateSwapId = swapParam ? parsePositiveId(swapParam) : undefined;
    const swapRoster = candidateSwapId !== undefined
        ? await directory.getSwapRoster(teamSlug, candidateSwapId)
        : undefined;

    let swapBannerText: string | undefined;
    if (swapRoster && scheduleContext.eventState) {
        const assignment = scheduleContext.eventState.shifts.getAssignment(
            swapRoster.swapAssignmentId);
        const shift = assignment
            ? scheduleContext.eventState.shifts.getShift(assignment.shiftId)
            : undefined;
        if (assignment && shift) {
            const timeLabel = formatTimeRange(
                toEventTime(assignment.startMs, scheduleContext.eventState.timeZone),
                toEventTime(assignment.endMs, scheduleContext.eventState.timeZone),
                { includeDay: true });
            swapBannerText =
                `Trading ${shift.name} (${timeLabel}) · Pick a teammate to swap shifts directly.`;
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
                { !!swapRoster &&
                    <VolunteerSwapRoster
                        eventSlug={scheduleContext.event.slug}
                        roster={swapRoster} /> }
                { !swapRoster &&
                    <VolunteerTeamRoster
                        eventSlug={scheduleContext.event.slug}
                        teamName={team.name}
                        volunteers={team.volunteers} /> }
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Volunteers', { event: 'event' });
