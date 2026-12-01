// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { forbidden, notFound } from 'next/navigation';

import Card from '@mui/material/Card';

import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { VendorScheduleCalendar } from './VendorScheduleCalendar';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getVendorSchedule } from '../../lib/data/vendorData';
import { parseVendorTeam } from '../../lib/vendorMetadata';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';

import { kAnyTeam } from '@lib/auth/access';
import { kVendorPresentation } from '../vendorPresentation';

/**
 * Vendor team schedule page for volunteers with `volunteers.vendor-teams` access. Only available
 * when at least one shift is scheduled for the requested vendor team.
 */
export default async function ScheduleVendorTeamPage(
    props: PageProps<'/schedule2/[event]/vendors/[team]'>)
{
    const { event: eventSlug, team: rawTeam } = await props.params;
    const { access, event } = await requireScheduleAccess(eventSlug);

    const team = parseVendorTeam(rawTeam);
    if (!team)
        notFound();

    if (!access.can('volunteers.vendor-teams', 'read', { event: event.slug, team: kAnyTeam }))
        forbidden();

    const { shifts, vendors } = await getVendorSchedule(event, team);
    if (!shifts.length)
        notFound();

    const presentation = kVendorPresentation[team];
    const Icon = presentation.icon;

    return (
        <Page
            header={
                <Header
                    description={presentation.description}
                    icon={ <Icon /> }
                    title={presentation.title} />
            }>
            <Card>
                <VendorScheduleCalendar
                    shifts={shifts}
                    startDate={event.startTime.toInstant().toString()}
                    timeZone={event.timeZone}
                    vendors={vendors} />
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ vendor: 'team' }, { event: 'event' });
