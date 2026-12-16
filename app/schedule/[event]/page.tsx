// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { OverviewAnnouncement } from './overview/OverviewAnnouncements';
import type { OverviewTileId } from './overview/OverviewTiles';
import type { OverviewVendorEntry } from './overview/OverviewVendorCard';
import type { ScheduleAccessContext } from './lib/access';
import { DutyBook } from './duty-book/DutyBook';
import { EventTickets } from './events/EventTickets';
import { HelpRequests } from './help-requests/HelpRequests';
import { MobileEventBanner } from './layout/EventBanner';
import { NardoAdvice } from './overview/NardoAdvice';
import { OverviewAnnouncements } from './overview/OverviewAnnouncements';
import { OverviewBackupCard } from './overview/OverviewBackupCard';
import { OverviewBackupSelector } from './overview/OverviewBackupSelector';
import { OverviewCompletedCard } from './overview/OverviewCompletedCard';
import { OverviewHelpRequestsCard } from './overview/OverviewHelpRequestsCard';
import { OverviewShiftCard } from './overview/OverviewShiftCard';
import { OverviewShiftOffersCard } from './overview/OverviewShiftOffersCard';
import { OverviewTiles } from './overview/OverviewTiles';
import { OverviewUnseenShiftsCard } from './overview/OverviewUnseenShiftsCard';
import { OverviewVendorCard } from './overview/OverviewVendorCard';
import { Page } from './components/Page';
import { VendorSchedule } from './vendors/VendorSchedule';
import { createScheduleMetadataFn } from './lib/generateScheduleMetadata';
import { formatShortRelativeTime } from './lib/format';
import { getNardoAdvice } from './advice/adviceData';
import { getOverviewShifts } from './overview/overviewShifts';
import { getScheduleLastSeenMap } from './lib/scheduleLastSeen';
import { getSchedulePath } from './lib/navigationTypes';
import { getVolunteerHotelBookings } from './hotel/hotelData';
import { hasKnowledgeBaseAccess } from './knowledge/knowledgeData';
import { readSetting, readSettings } from '@lib/Settings';
import { readUserSettings } from '@lib/UserSettings';
import { requireScheduleAccess } from './lib/access';
import { selectOverviewShiftOffers } from './overview/OverviewShiftOffersSelector';
import { selectOverviewUnseenShifts } from './overview/OverviewUnseenShiftsSelector';

import { kAnyTeam } from '@lib/auth/access';
import { kDefaultUnseenShiftWarningHours, kDismissibleOverviewTileSettings } from './Constants';

/**
 * Renders the volunteer's actionable CTA tiles.
 */
async function OverviewActions(props: { context: ScheduleAccessContext }) {
    const { currentTime, event, user } = props.context;

    const [ dutyBookSummary, hotelBookings, scannerEnabled, ticket, userSettings ] =
        await Promise.all([
            new DutyBook(props.context).getUnreadSummary(),
            getVolunteerHotelBookings(event, user.id),
            readSetting('schedule-enable-scanner'),
            new EventTickets(event).getVolunteerTicket(user.id),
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
    if (dutyBookSummary)
        tiles.push('duty-book');

    tiles.push('schedule');

    return (
        <OverviewTiles
            key={tiles.join(',')}
            dutyBookSubtitle={dutyBookSubtitle}
            dutyBookUnread={dutyBookUnread}
            eventSlug={event.slug}
            tiles={tiles} />
    );
}

/**
 * Renders the volunteer's active and next upcoming shift card when they have remaining shifts.
 */
function OverviewShifts(props: { context: ScheduleAccessContext }) {
    const shifts = getOverviewShifts(props.context);
    if (!shifts)
        return null;

    if (shifts.completed) {
        return (
            <OverviewCompletedCard
                eventName={props.context.event.shortName}
                firstName={props.context.user.firstName}
                summary={shifts.completed} />
        );
    }

    return <OverviewShiftCard eventSlug={props.context.event.slug} shifts={shifts} />;
}

/**
 * Renders the expandable backup volunteers card when any visible volunteers are on backup.
 */
function OverviewBackup(props: { context: ScheduleAccessContext }) {
    const backup = new OverviewBackupSelector(props.context).select();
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
    if (!fullVendorAccess)
        return null;

    const requestedTeams = [ 'first-aid', 'security' ] as const;
    const overview = await new VendorSchedule(event).getTeamsOverview(requestedTeams, currentTime);
    const entries: OverviewVendorEntry[] = requestedTeams.map(team => {
        const data = overview.get(team)!;
        return {
            clickable: data.hasSchedule,
            names: data.activeNames,
            team,
        };
    });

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
    const announcements: OverviewAnnouncement[] = [];
    for (const team of eventState.volunteers.getTeams()) {
        if (!teamIds.has(team.id))
            continue;

        const message = team.announcement?.trim();
        if (message) {
            announcements.push({
                message,
                teamColour: team.colourLight,
                teamId: team.id,
                teamName: team.name,
                updatedAtMs: team.announcementUpdatedMs,
            });
        }
    }

    if (!announcements.length)
        return null;

    announcements.sort((a, b) =>
        ((b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)) || a.teamName.localeCompare(b.teamName));

    const latestUpdatedAtMs = announcements[0].updatedAtMs;
    const updatedLabel = latestUpdatedAtMs !== undefined
        ? formatShortRelativeTime(latestUpdatedAtMs, props.context.currentTime.epochMilliseconds)
        : undefined;

    return (
        <OverviewAnnouncements
            data={{ announcements, showTeamHeaders: teamIds.size > 1 }}
            updatedLabel={updatedLabel} />
    );
}

/**
 * Renders an expandable warning card for team leads when volunteers have a contribution shift
 * starting within 30 minutes and have not opened the schedule portal recently.
 */
async function OverviewUnseenShifts(props: { context: ScheduleAccessContext }) {
    const { currentTime, event, eventState, hasTimeOffset, user, volunteers } = props.context;
    if (!volunteers.hasLeadTeams())
        return null;

    const [ lastSeenByUser, configuredHours ] = await Promise.all([
        getScheduleLastSeenMap({ dryRun: hasTimeOffset }),
        readSetting('schedule-unseen-shift-warning-hours'),
    ]);

    const data = selectOverviewUnseenShifts({
        eventState,
        lastSeenByUser,
        nowMs: currentTime.epochMilliseconds,
        thresholdHours: configuredHours ?? kDefaultUnseenShiftWarningHours,
        viewerUserId: user.id,
        volunteers,
    });

    if (!data)
        return null;

    return <OverviewUnseenShiftsCard data={data} eventSlug={event.slug} />;
}

/**
 * Renders an expandable warning card for team leads when volunteers have offered up an assigned
 * future shift for approval, linking strictly to the admin schedule.
 */
async function OverviewShiftOffers(props: { context: ScheduleAccessContext }) {
    const { currentTime, event, eventState, volunteers } = props.context;
    if (!volunteers.hasLeadTeams() || !await readSetting('schedule-enable-shift-offers'))
        return null;

    const data = selectOverviewShiftOffers({
        eventState,
        nowMs: currentTime.epochMilliseconds,
        volunteers,
    });

    if (!data)
        return null;

    return <OverviewShiftOffersCard data={data} eventSlug={event.slug} />;
}

/**
 * Renders the urgent help requests alert card when the signed-in volunteer has
 * `event.help-requests` access and at least one unacknowledged request is open.
 */
async function OverviewHelpRequests(props: { context: ScheduleAccessContext }) {
    const { access, currentTime, event } = props.context;
    if (!access.can('event.help-requests', { event: event.slug }))
        return null;

    const requests = await HelpRequests.getPending(event.id);
    if (!requests.length)
        return null;

    return (
        <OverviewHelpRequestsCard
            eventSlug={event.slug}
            nowMs={currentTime.epochMilliseconds}
            requests={requests} />
    );
}

/**
 * Overview landing page for the event schedule portal.
 */
export default async function ScheduleLandingPage(props: PageProps<'/schedule/[event]'>) {
    const { event: eventSlug } = await props.params;
    const context = await requireScheduleAccess(eventSlug);

    return (
        <Page banner={ <MobileEventBanner eventSlug={context.event.slug} /> }>
            <OverviewActions context={context} />
            <OverviewShifts context={context} />
            <OverviewHelpRequests context={context} />
            <OverviewAnnouncementsSection context={context} />
            <OverviewShiftOffers context={context} />
            <OverviewUnseenShifts context={context} />
            <OverviewBackup context={context} />
            <OverviewVendors context={context} />
            <OverviewResources context={context} />
            <OverviewAdvice context={context} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ event: 'event' });
