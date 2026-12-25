// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import { Header } from '../../components/Header';
import { IconBadge } from '../../components/IconBadge';
import { Page } from '../../components/Page';
import { VendorSchedule } from '../VendorSchedule';
import { VendorScheduleCalendar } from './VendorScheduleCalendar';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { parseVendorTeam } from '../vendorPresentation';
import { requireScheduleAccess } from '../../lib/access';
import { resolveVendorScheduleDays } from '../vendorScheduleDays';

import { kVendorPresentation } from '../vendorPresentation';

/**
 * Vendor team schedule page for volunteers with `volunteers.vendor-teams` access. Only available
 * when at least one shift is scheduled for the requested vendor team.
 */
export default async function ScheduleVendorTeamPage(
    props: PageProps<'/schedule/[event]/vendors/[team]'>)
{
    const { event: eventSlug, team: rawTeam } = await props.params;
    const team = parseVendorTeam(rawTeam);
    if (!team)
        notFound();

    const { currentTime, event, hasTimeOffset } = await requireScheduleAccess(
        eventSlug, { permission: { operation: 'read', permission: 'volunteers.vendor-teams' } });

    const { shifts, vendors } = await new VendorSchedule(event).getTeamSchedule(team);
    if (!shifts.length)
        notFound();

    const { days, initialDayIndex } = resolveVendorScheduleDays(event, shifts, currentTime);

    const presentation = kVendorPresentation[team];
    const Icon = presentation.icon;

    return (
        <Page
            header={
                <Header
                    description={presentation.description}
                    leading={
                        <IconBadge size="lg" tone={presentation.tone}>
                            <Icon />
                        </IconBadge>
                    }
                    title={presentation.title} />
            }>
            <VendorScheduleCalendar
                days={days}
                initialDayIndex={initialDayIndex}
                shifts={shifts}
                showCurrentTimeIndicator={!hasTimeOffset}
                timeZone={event.timeZone}
                vendors={vendors} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ vendor: 'team' }, { event: 'event' });
