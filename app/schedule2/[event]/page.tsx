// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { OverviewTileId } from './overview/OverviewTiles';
import type { OverviewVendorEntry } from './overview/OverviewVendorCard';
import type { ScheduleAccessContext } from './lib/access';
import { MobileEventBanner } from './layout/EventBanner';
import { NardoAdvice } from './overview/NardoAdvice';
import { OverviewAnnouncements } from './overview/OverviewAnnouncements';
import { OverviewBackupCard } from './overview/OverviewBackupCard';
import { OverviewShiftCard } from './overview/OverviewShiftCard';
import { OverviewTiles } from './overview/OverviewTiles';
import { OverviewVendorCard } from './overview/OverviewVendorCard';
import { Page } from './components/Page';
import { createScheduleMetadataFn } from './lib/generateScheduleMetadata';
import { formatShortRelativeTime } from './lib/format';
import { getActiveVendors, hasVendorSchedule } from './vendors/vendorData';
import { getDutyBookUnreadSummary } from './duty-book/dutyBookData';
import { getNardoAdvice } from './advice/adviceData';
import { getOverviewBackup } from './overview/overviewBackup';
import { getOverviewShifts } from './overview/overviewShifts';
import { getSchedulePath } from './lib/navigationTypes';
import { getVolunteerHotelBookings } from './hotel/hotelData';
import { getVolunteerTicket } from './ticket/volunteerTicketData';
import { hasKnowledgeBaseAccess } from './knowledge/knowledgeData';
import { readSetting, readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from './lib/access';
import { selectVolunteerAnnouncements } from './overview/overviewAnnouncementsData';

import { kAnyTeam } from '@lib/auth/access';
import { kDismissibleOverviewTileSettings } from './Constants';
import { kVendorTeam } from '@lib/database/Types';

/**
 * Renders the volunteer's actionable CTA tiles.
 */
async function OverviewActions(props: { context: ScheduleAccessContext }) {
    const { currentTime, event, eventState, user, volunteers } = props.context;

    const dutyBooks = (eventState?.volunteers.getTeams() ?? [])
        .filter(team => volunteers.canSeeDutyBook(team.id))
        .map(team => ({ id: team.id, name: team.name, team: team.slug }));
    const dutyBookSegment = dutyBooks.length === 1
        ? `/duty-book/${dutyBooks[0].team}`
        : '/duty-book';

    const [ dutyBookSummary, hotelBookings, scannerEnabled, ticket, userSettings ] =
        await Promise.all([
            dutyBooks.length > 0
                ? getDutyBookUnreadSummary(event.id, dutyBooks, user.id, volunteers)
                : undefined,
            getVolunteerHotelBookings(event, user.id),
            readSetting('schedule-enable-scanner'),
            getVolunteerTicket(event, user.id),
            readUserSettings(user.id, [
                kDismissibleOverviewTileSettings.hotel,
                kDismissibleOverviewTileSettings.ticket,
            ], /* disableFallback= */ true),
        ]);

    const dutyBookUnread = dutyBookSummary?.unreadCount ?? 0;
    const dutyBookSubtitle =
        dutyBookUnread > 0 && dutyBookSummary?.latestUpdatedMs !== undefined
            ? `Updated ${formatShortRelativeTime(
                dutyBookSummary.latestUpdatedMs, currentTime.epochMilliseconds)}`
            : undefined;

    const tiles: OverviewTileId[] = [];
    if (!!ticket && !userSettings[kDismissibleOverviewTileSettings.ticket])
        tiles.push('ticket');
    if (hotelBookings.length > 0 && !userSettings[kDismissibleOverviewTileSettings.hotel])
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
 * Renders the volunteer's active and next upcoming shift card when they have remaining shifts.
 */
async function OverviewShifts(props: { context: ScheduleAccessContext }) {
    const shifts = await getOverviewShifts(props.context);
    if (!shifts)
        return null;

    return <OverviewShiftCard eventSlug={props.context.event.slug} shifts={shifts} />;
}

/**
 * Renders the expandable backup volunteers card when any visible volunteers are on backup.
 */
function OverviewBackup(props: { context: ScheduleAccessContext }) {
    const backup = getOverviewBackup(props.context);
    if (!backup)
        return null;

    return <OverviewBackupCard data={backup} eventSlug={props.context.event.slug} />;
}

/**
 * Renders the unified on-site First Aid and Security card based on portal settings and
 * `volunteers.vendor-teams` access.
 */
async function OverviewVendors(props: { context: ScheduleAccessContext }) {
    const { access, currentTime, event } = props.context;

    const fullVendorAccess = access.can('volunteers.vendor-teams', 'read', {
        event: event.slug,
        team: kAnyTeam,
    });

    const settings = fullVendorAccess
        ? undefined
        : await readSettings([
            'schedule-vendor-first-aid-card',
            'schedule-vendor-security-card',
        ]);

    const showFirstAid = fullVendorAccess || !!settings?.['schedule-vendor-first-aid-card'];
    const showSecurity = fullVendorAccess || !!settings?.['schedule-vendor-security-card'];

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
 * Renders the FAQ and Feedback tiles between the vendors card and Del a Rie Advies.
 */
async function OverviewResources(props: { context: ScheduleAccessContext }) {
    const hasKnowledgeBase = await hasKnowledgeBaseAccess(props.context);

    const tiles: OverviewTileId[] = [];
    if (hasKnowledgeBase)
        tiles.push('knowledge');
    tiles.push('feedback');

    return (
        <OverviewTiles
            key={tiles.join(',')}
            compact
            eventSlug={props.context.event.slug}
            tiles={tiles} />
    );
}

/**
 * Renders the rotating Del a Rie Advies banner card when enabled in portal settings.
 */
async function OverviewAdvice(props: { context: ScheduleAccessContext }) {
    const { currentTime, event } = props.context;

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
 * Renders active per-team announcements for the signed-in volunteer when any are set.
 */
function OverviewAnnouncementsSection(props: { context: ScheduleAccessContext }) {
    const { eventState } = props.context;
    const volunteer = eventState?.volunteers.getVolunteer(props.context.user.id);
    if (!eventState || !volunteer)
        return null;

    const teamIds = new Set(volunteer.participations.map(participation => participation.teamId));
    const data = selectVolunteerAnnouncements(eventState.volunteers.getTeams(), teamIds);
    if (!data)
        return null;

    const updatedLabel = data.latestUpdatedAtMs !== undefined
        ? formatShortRelativeTime(
            data.latestUpdatedAtMs, props.context.currentTime.epochMilliseconds)
        : undefined;

    return <OverviewAnnouncements data={data} updatedLabel={updatedLabel} />;
}

/**
 * Overview landing page for the event schedule portal.
 */
export default async function ScheduleLandingPage(props: PageProps<'/schedule2/[event]'>) {
    const { event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);

    return (
        <Page banner={ <MobileEventBanner eventSlug={context.event.slug} /> }>
            <OverviewAnnouncementsSection context={context} />
            <OverviewActions context={context} />
            <OverviewShifts context={context} />
            <OverviewBackup context={context} />
            <OverviewVendors context={context} />
            <OverviewResources context={context} />
            <OverviewAdvice context={context} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ event: 'event' });
