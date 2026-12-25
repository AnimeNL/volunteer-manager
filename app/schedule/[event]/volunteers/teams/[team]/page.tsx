// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';

import { Header } from '../../../components/Header';
import { Page } from '../../../components/Page';
import { VolunteerDirectory } from '../../VolunteerDirectory';
import { VolunteerTeamRoster } from '../../VolunteerTeamRoster';
import { createScheduleMetadataFn } from '../../../lib/generateScheduleMetadata';
import { pluralize } from '../../../lib/format';
import { requireScheduleAccess } from '../../../lib/access';

/**
 * Team volunteer roster spoke page for the schedule portal.
 */
export default async function ScheduleVolunteerTeamPage(
    props: PageProps<'/schedule/[event]/volunteers/teams/[team]'>)
{
    const { event: eventSlug, team: teamSlug } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);
    const directory = new VolunteerDirectory(scheduleContext);
    const team = directory.getTeamDetail(teamSlug);
    if (!team)
        notFound();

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
            <VolunteerTeamRoster
                eventSlug={scheduleContext.event.slug}
                teamName={team.name}
                volunteers={team.volunteers} />
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Volunteers', { event: 'event' });
