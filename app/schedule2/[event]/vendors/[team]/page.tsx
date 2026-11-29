// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { forbidden, notFound } from 'next/navigation';

import Card from '@mui/material/Card';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';

import { Header, HeaderAsyncSlot, HeaderTextSlot } from '../../components/Header';
import { Page, SuspenseReveal } from '../../components/Page';
import { VendorScheduleCalendar } from './VendorScheduleCalendar';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getVendorSchedule } from '../../lib/data/vendorData';
import { parseVendorTeam } from '../../lib/vendorMetadata';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';

import { kAnyTeam } from '@lib/auth/access';
import { kVendorCalendarHeightPx } from '../../lib/vendorMetadata';
import { kVendorPresentation } from '../vendorPresentation';

const loadVendorSchedulePage = cache(
    async (params: Promise<{ event: string; team: string }>) => {
        const { event: eventSlug, team: rawTeam } = await params;
        const { access, event } = await requireScheduleAccess(eventSlug);

        const team = parseVendorTeam(rawTeam);
        if (!team)
            return { status: 'not-found' as const };

        if (!access.can('volunteers.vendor-teams', 'read', { event: event.slug, team: kAnyTeam }))
            return { status: 'forbidden' as const };

        const { shifts, vendors } = await getVendorSchedule(event, team);
        if (!shifts.length)
            return { status: 'not-found' as const };

        return {
            event,
            shifts,
            status: 'ok' as const,
            team,
            vendors,
        };
    });

/**
 * Authenticates the request behind `<Suspense>`, validates the vendor team parameter,
 * `volunteers.vendor-teams` permission, and shift availability, and renders the vendor schedule
 * calendar.
 */
async function VendorScheduleContent(
    props: { params: Promise<{ event: string; team: string }> })
{
    const result = await loadVendorSchedulePage(props.params);
    if (result.status === 'forbidden')
        forbidden();
    if (result.status === 'not-found')
        notFound();

    return (
        <VendorScheduleCalendar
            shifts={result.shifts}
            startDate={result.event.startTime.toInstant().toString()}
            timeZone={result.event.timeZone}
            vendors={result.vendors} />
    );
}

/**
 * Skeleton placeholder matching the fixed three-day calendar layout while vendor shifts stream.
 */
function VendorScheduleSkeleton() {
    return (
        <Stack spacing={1.5} sx={{ height: kVendorCalendarHeightPx, p: 1.5 }}>
            <Stack direction="row" spacing={1.5} sx={{ pl: 6 }}>
                <Skeleton variant="rounded" height={44} sx={{ flex: '1 1 0' }} />
                <Skeleton variant="rounded" height={44} sx={{ flex: '1 1 0' }} />
                <Skeleton variant="rounded" height={44} sx={{ flex: '1 1 0' }} />
            </Stack>
            <Skeleton variant="rounded" height="100%" sx={{ flex: '1 1 auto' }} />
        </Stack>
    );
}

/**
 * Vendor team schedule page for volunteers with `volunteers.vendor-teams` access. Only available
 * when at least one shift is scheduled for the requested vendor team.
 */
export default function ScheduleVendorTeamPage(
    props: PageProps<'/schedule2/[event]/vendors/[team]'>)
{
    return (
        <Page
            header={
                <Header
                    description={
                        <HeaderTextSlot
                            resolve={async () => {
                                const result = await loadVendorSchedulePage(props.params);
                                return result.status === 'ok'
                                    ? kVendorPresentation[result.team].description
                                    : null;
                            }}
                            width={220} />
                    }
                    icon={
                        <HeaderAsyncSlot
                            fallback={ <ShieldOutlinedIcon /> }
                            resolve={async () => {
                                const result = await loadVendorSchedulePage(props.params);
                                const Icon = result.status === 'ok'
                                    ? kVendorPresentation[result.team].icon
                                    : ShieldOutlinedIcon;
                                return <Icon />;
                            }} />
                    }
                    title={
                        <HeaderTextSlot
                            resolve={async () => {
                                const result = await loadVendorSchedulePage(props.params);
                                return result.status === 'ok'
                                    ? kVendorPresentation[result.team].title
                                    : null;
                            }}
                            width={110} />
                    } />
            }>
            <Card>
                <SuspenseReveal fallback={ <VendorScheduleSkeleton /> }>
                    <VendorScheduleContent params={props.params} />
                </SuspenseReveal>
            </Card>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ vendor: 'team' }, { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
