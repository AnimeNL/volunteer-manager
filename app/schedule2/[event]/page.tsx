// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';

import type { OverviewTileId } from './overview/OverviewTiles';
import type { OverviewVendorEntry } from './overview/OverviewVendorCard';
import { MobileEventBanner } from './components/EventBanner';
import { NardoAdvice } from './overview/NardoAdvice';
import { OverviewShiftCard } from './overview/OverviewShiftCard';
import { OverviewTiles } from './overview/OverviewTiles';
import { OverviewVendorCard } from './overview/OverviewVendorCard';
import { Page, SuspenseReveal } from './components/Page';
import { createScheduleMetadataFn } from './lib/generateScheduleMetadata';
import { formatShortRelativeTime } from './lib/format';
import { getActiveVendors, hasVendorSchedule } from './lib/data/vendorData';
import { getDutyBookUnreadSummary } from './lib/data/dutyBookData';
import { getNardoAdvice } from './lib/data/adviceData';
import { getNavigationData } from './lib/scheduleData';
import { getOverviewShifts } from './lib/data/volunteerData';
import { getSchedulePath } from './lib/navigationTypes';
import { getVolunteerHotelBookings } from './lib/data/hotelData';
import { getVolunteerTicket } from './lib/data/ticketData';
import { hasKnowledgeBaseAccess } from './lib/data/knowledgeData';
import { readSetting, readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from './lib/getScheduleAccess';

import { kAnyTeam } from '@lib/auth/access';
import { kVendorTeam } from '@lib/database/Types';

/**
 * Authenticates the overview request behind `<Suspense>` and renders the volunteer's actionable
 * CTA tiles.
 */
async function OverviewActions(props: { params: Promise<{ event: string }> }) {
    const { event: eventSlug } = await props.params;
    const { currentTime, event, user } = await requireScheduleAccess(eventSlug);

    const [ hotelBookings, navigationData, scannerEnabled, ticket, userSettings ] =
        await Promise.all([
            getVolunteerHotelBookings(event, user.id),
            getNavigationData(event.slug),
            readSetting('schedule-enable-scanner'),
            getVolunteerTicket(event, user.id),
            readUserSettings(user.id, [
                'user-schedule-hide-hotel-tile',
                'user-schedule-hide-ticket-tile',
            ], /* disableFallback= */ true),
        ]);

    const dutyBooks = navigationData?.dutyBooks ?? [];
    const dutyBookSegment = dutyBooks.length === 1
        ? `/duty-book/${dutyBooks[0].team}`
        : '/duty-book';

    const dutyBookSummary = dutyBooks.length > 0
        ? await getDutyBookUnreadSummary(event.id, dutyBooks.map(entry => entry.id), user.id)
        : undefined;
    const dutyBookUnread = dutyBookSummary?.unreadCount ?? 0;
    const dutyBookSubtitle =
        dutyBookUnread > 0 && dutyBookSummary?.latestUpdatedMs !== undefined
            ? `Updated ${formatShortRelativeTime(
                dutyBookSummary.latestUpdatedMs, currentTime.epochMilliseconds)}`
            : undefined;

    const tiles: OverviewTileId[] = [];
    if (!!ticket && !userSettings['user-schedule-hide-ticket-tile'])
        tiles.push('ticket');
    if (hotelBookings.length > 0 && !userSettings['user-schedule-hide-hotel-tile'])
        tiles.push('hotel');
    if (scannerEnabled)
        tiles.push('scanner');
    if (dutyBooks.length > 0)
        tiles.push('duty-book');

    tiles.push('schedule');

    return (
        <OverviewTiles
            key={tiles.join(',')}
            dutyBookSegment={dutyBookSegment}
            dutyBookSubtitle={dutyBookSubtitle}
            dutyBookUnread={dutyBookUnread}
            eventSlug={event.slug}
            tiles={tiles} />
    );
}

/**
 * Skeleton placeholder matching the responsive Bento action tile layout while data streams.
 */
function OverviewActionsSkeleton() {
    return (
        <Grid container spacing={1.25}>
            <Grid size={{ xs: 12, md: 5 }}>
                <Skeleton variant="rounded" height={80} />
            </Grid>
            <Grid container spacing={1.25} size={{ xs: 12, md: 7 }}>
                <Grid size="grow">
                    <Skeleton variant="rounded" height={80} />
                </Grid>
                <Grid size="grow">
                    <Skeleton variant="rounded" height={80} />
                </Grid>
                <Grid size="grow">
                    <Skeleton variant="rounded" height={80} />
                </Grid>
            </Grid>
        </Grid>
    );
}

/**
 * Authenticates the overview request behind `<Suspense>` and renders the volunteer's active and
 * next upcoming shift card when they have remaining shifts.
 */
async function OverviewShifts(props: { params: Promise<{ event: string }> }) {
    const { event: eventSlug } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);

    const shifts = await getOverviewShifts(scheduleContext);
    if (!shifts)
        return null;

    return <OverviewShiftCard eventSlug={scheduleContext.event.slug} shifts={shifts} />;
}

/**
 * Skeleton placeholder matching the overview shift card while data streams.
 */
function OverviewShiftsSkeleton() {
    return <Skeleton variant="rounded" height={76} />;
}

/**
 * Authenticates the overview request behind `<Suspense>` and renders the unified on-site First Aid
 * and Security card based on portal settings and `volunteers.vendor-teams` access.
 */
async function OverviewVendors(props: { params: Promise<{ event: string }> }) {
    const { event: eventSlug } = await props.params;
    const { access, currentTime, event } = await requireScheduleAccess(eventSlug);

    const fullVendorAccess = access.can('volunteers.vendor-teams', 'read', {
        event: event.slug,
        team: kAnyTeam,
    });

    const settings = await readSettings([
        'schedule-vendor-first-aid-card',
        'schedule-vendor-security-card',
    ]);

    const showFirstAid = fullVendorAccess || !!settings['schedule-vendor-first-aid-card'];
    const showSecurity = fullVendorAccess || !!settings['schedule-vendor-security-card'];

    if (!showFirstAid && !showSecurity)
        return null;

    const [ firstAidNames, firstAidScheduled, securityNames, securityScheduled ] =
        await Promise.all([
            showFirstAid ? getActiveVendors(event, kVendorTeam.FirstAid, currentTime) : undefined,
            showFirstAid && fullVendorAccess
                ? hasVendorSchedule(event, kVendorTeam.FirstAid)
                : false,
            showSecurity ? getActiveVendors(event, kVendorTeam.Security, currentTime) : undefined,
            showSecurity && fullVendorAccess
                ? hasVendorSchedule(event, kVendorTeam.Security)
                : false,
        ]);

    const entries: OverviewVendorEntry[] = [];
    if (firstAidNames !== undefined) {
        entries.push({
            clickable: firstAidScheduled,
            names: firstAidNames,
            team: kVendorTeam.FirstAid,
        });
    }
    if (securityNames !== undefined) {
        entries.push({
            clickable: securityScheduled,
            names: securityNames,
            team: kVendorTeam.Security,
        });
    }

    return <OverviewVendorCard entries={entries} eventSlug={event.slug} />;
}

/**
 * Skeleton placeholder matching the unified two-row on-site vendor card while data streams.
 */
function OverviewVendorsSkeleton() {
    const row = (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 1.5, py: 1.25 }}>
            <Skeleton variant="rounded" width={32} height={32} sx={{ borderRadius: '10px' }} />
            <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
                <Skeleton variant="text" width={72} height={18} />
                <Skeleton variant="text" width={136} height={18} />
            </Box>
        </Stack>
    );

    return (
        <Card>
            {row}
            <Divider />
            {row}
        </Card>
    );
}

/**
 * Authenticates the overview request behind `<Suspense>` and renders the dismissible Knowledge base
 * and Feedback tiles between the vendors card and Del a Rie Advies.
 */
async function OverviewResources(props: { params: Promise<{ event: string }> }) {
    const { event: eventSlug } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);

    const [ hasKnowledgeBase, userSettings ] = await Promise.all([
        hasKnowledgeBaseAccess(scheduleContext),
        readUserSettings(scheduleContext.user.id, [
            'user-schedule-hide-feedback-tile',
            'user-schedule-hide-knowledge-tile',
        ], /* disableFallback= */ true),
    ]);

    const tiles: OverviewTileId[] = [];
    if (hasKnowledgeBase && !userSettings['user-schedule-hide-knowledge-tile'])
        tiles.push('knowledge');
    if (!userSettings['user-schedule-hide-feedback-tile'])
        tiles.push('feedback');

    if (!tiles.length)
        return null;

    return (
        <OverviewTiles
            key={tiles.join(',')}
            compact
            eventSlug={scheduleContext.event.slug}
            tiles={tiles} />
    );
}

/**
 * Skeleton placeholder matching the two-tile Knowledge base and Feedback row while data streams.
 */
function OverviewResourcesSkeleton() {
    return (
        <Grid container spacing={1.25}>
            <Grid size="grow">
                <Skeleton variant="rounded" height={54} />
            </Grid>
            <Grid size="grow">
                <Skeleton variant="rounded" height={54} />
            </Grid>
        </Grid>
    );
}

/**
 * Authenticates the overview request behind `<Suspense>` and renders the rotating Del a Rie Advies
 * banner card when enabled in portal settings.
 */
async function OverviewAdvice(props: { params: Promise<{ event: string }> }) {
    const { event: eventSlug } = await props.params;
    const { currentTime, event } = await requireScheduleAccess(eventSlug);

    const settings = await readSettings([
        'schedule-del-a-rie-advies',
        'schedule-del-a-rie-advies-genai',
        'schedule-del-a-rie-advies-time-limit',
    ]);

    if (!settings['schedule-del-a-rie-advies'])
        return null;

    const advice = await getNardoAdvice(
        settings['schedule-del-a-rie-advies-time-limit'] ?? 5, currentTime);
    if (!advice)
        return null;

    const href = settings['schedule-del-a-rie-advies-genai']
        ? getSchedulePath(event.slug, '/advice')
        : undefined;

    return (
        <NardoAdvice href={href}>
            {advice}
        </NardoAdvice>
    );
}

/**
 * Skeleton placeholder matching the full-bleed Del a Rie Advies banner card while data streams.
 */
function OverviewAdviceSkeleton() {
    return <Skeleton variant="rounded" sx={{ height: { xs: 148, md: 200 } }} />;
}

/**
 * Overview landing page for the event schedule portal.
 */
export default function ScheduleLandingPage(props: PageProps<'/schedule2/[event]'>) {
    return (
        <Page banner={ <MobileEventBanner params={props.params} /> }>
            <SuspenseReveal fallback={ <OverviewActionsSkeleton /> }>
                <OverviewActions params={props.params} />
            </SuspenseReveal>
            <SuspenseReveal fallback={ <OverviewShiftsSkeleton /> }>
                <OverviewShifts params={props.params} />
            </SuspenseReveal>
            <SuspenseReveal fallback={ <OverviewVendorsSkeleton /> }>
                <OverviewVendors params={props.params} />
            </SuspenseReveal>
            <SuspenseReveal fallback={ <OverviewResourcesSkeleton /> }>
                <OverviewResources params={props.params} />
            </SuspenseReveal>
            <SuspenseReveal fallback={ <OverviewAdviceSkeleton /> }>
                <OverviewAdvice params={props.params} />
            </SuspenseReveal>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ event: 'event' });
export const instant = true;
export const prefetch = 'partial';
