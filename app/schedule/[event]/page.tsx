// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Stack from '@mui/material/Stack';

import type { OverviewAnnouncement } from './overview/OverviewAnnouncements';
import type { OverviewTileId } from './overview/OverviewTiles';
import type { OverviewVendorEntry } from './overview/OverviewVendorCard';
import type { ScheduleAccessContext } from './lib/access';
import { DutyBook } from './duty-book/DutyBook';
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
import { OverviewShiftSwapsCard } from './overview/OverviewShiftSwapsCard';
import { OverviewTiles } from './overview/OverviewTiles';
import { OverviewUnseenShiftsCard } from './overview/OverviewUnseenShiftsCard';
import { OverviewVendorCard } from './overview/OverviewVendorCard';
import { Page } from './components/Page';
import { ShiftSwapStore } from './volunteers/ShiftSwapStore';
import { VendorSchedule } from './vendors/VendorSchedule';
import { createScheduleMetadataFn } from './lib/generateScheduleMetadata';
import { formatShortRelativeTime } from './lib/format';
import { getNardoAdvice } from './advice/adviceData';
import { getOverviewShifts } from './overview/overviewShifts';
import { getScheduleLastSeenMap } from './lib/scheduleLastSeen';
import { getSchedulePath } from './lib/navigationTypes';
import { getVolunteerOverviewTileStatus } from './overview/overviewTileStatus';
import { hasKnowledgeBaseAccess } from './knowledge/knowledgeData';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from './lib/access';
import { selectOverviewShiftOffers } from './overview/OverviewShiftOffersSelector';
import { selectOverviewUnseenShifts } from './overview/OverviewUnseenShiftsSelector';
import db, { kSubscriptionType, tSubscriptions } from '@lib/database';

import { kAnyTeam } from '@lib/auth/access';
import { kDefaultUnseenShiftWarningHours } from './Constants';

/**
 * Renders the volunteer's actionable CTA tiles.
 */
async function OverviewActions(props: {
    context: ScheduleAccessContext;
    scannerEnabled: boolean;
}) {
    const { currentTime, event, user } = props.context;

    const [ dutyBookSummary, { hotelBookings, hotelDismissed, ticket, ticketDismissed } ] =
        await Promise.all([
            new DutyBook(props.context).getUnreadSummary(),
            getVolunteerOverviewTileStatus(event, user.id),
        ]);

    const dutyBookUnread = dutyBookSummary?.unreadCount ?? 0;
    const dutyBookSubtitle =
        dutyBookUnread > 0 && dutyBookSummary?.latestUpdatedMs !== undefined
            ? `Updated ${formatShortRelativeTime(
                dutyBookSummary.latestUpdatedMs, currentTime.epochMilliseconds)}`
            : undefined;

    const arrivalTiles: OverviewTileId[] = [];
    if (!!ticket && !ticketDismissed)
        arrivalTiles.push('ticket');
    if (hotelBookings.length > 0 && !hotelDismissed)
        arrivalTiles.push('hotel');

    const tiles: OverviewTileId[] = [];
    if (props.scannerEnabled)
        tiles.push('scanner');
    if (dutyBookSummary)
        tiles.push('duty-book');

    tiles.push('events', 'schedule');

    return (
        <Stack spacing={1.25}>
            <OverviewTiles
                compact
                eventSlug={event.slug}
                tiles={arrivalTiles} />
            <OverviewTiles
                dutyBookSubtitle={dutyBookSubtitle}
                dutyBookUnread={dutyBookUnread}
                eventSlug={event.slug}
                tiles={tiles} />
        </Stack>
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
            compact
            eventSlug={props.context.event.slug}
            tiles={tiles} />
    );
}

/**
 * Renders the rotating Del a Rie Advies banner card when enabled in portal settings.
 */
async function OverviewAdvice(props: {
    context: ScheduleAccessContext;
    enabled: boolean;
    genaiEnabled: boolean;
    timeLimitMinutes: number;
}) {
    const { currentTime, event } = props.context;
    if (!props.enabled)
        return null;

    const advice = await getNardoAdvice(props.timeLimitMinutes, currentTime);
    if (!advice)
        return null;

    const href = props.genaiEnabled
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
                teamColourDark: team.colourDark,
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
async function OverviewUnseenShifts(props: {
    context: ScheduleAccessContext;
    thresholdHours: number;
}) {
    const { currentTime, event, eventState, hasTimeOffset, user, volunteers } = props.context;
    if (!eventState || !volunteers.hasLeadTeams() || props.thresholdHours <= 0)
        return null;

    const lastSeenByUser = await getScheduleLastSeenMap({ dryRun: hasTimeOffset });
    const data = selectOverviewUnseenShifts({
        eventState,
        lastSeenByUser,
        nowMs: currentTime.epochMilliseconds,
        thresholdHours: props.thresholdHours,
        viewerUserId: user.id,
        volunteers,
    });

    if (!data)
        return null;

    return <OverviewUnseenShiftsCard data={data} eventSlug={event.slug} />;
}

/**
 * Renders an expandable warning card for team leads subscribed to shift-offer notifications when
 * volunteers have offered up an assigned future shift for approval.
 */
async function OverviewShiftOffers(props: {
    context: ScheduleAccessContext;
    enabled: boolean;
}) {
    const { access, currentTime, event, eventState, user, volunteers } = props.context;
    if (!eventState || !volunteers.hasLeadTeams() || !props.enabled)
        return null;

    const updatableLeadTeams = volunteers.getLeadTeams().filter(team =>
        access.can('volunteers.schedules', 'update', {
            event: event.slug,
            team: team.slug,
        }));
    if (!updatableLeadTeams.length)
        return null;

    const nowMs = currentTime.epochMilliseconds;
    const pending = eventState.shifts.getPendingShiftOffers({
        afterMs: nowMs,
        teamIds: new Set(updatableLeadTeams.map(team => team.id)),
    });
    if (!pending.length)
        return null;

    const rows = await db.selectFrom(tSubscriptions)
        .where(tSubscriptions.subscriptionUserId.equals(user.id)
            .and(tSubscriptions.subscriptionType.equals(kSubscriptionType.ShiftOffer))
            .and(tSubscriptions.subscriptionTypeId.in(updatableLeadTeams.map(team => team.id)))
            .and(tSubscriptions.subscriptionChannelEmail.equals(true)
                .or(tSubscriptions.subscriptionChannelNotification.equals(true))
                .or(tSubscriptions.subscriptionChannelSms.equals(true))
                .or(tSubscriptions.subscriptionChannelWhatsapp.equals(true))))
        .selectOneColumn(tSubscriptions.subscriptionTypeId)
        .executeSelectMany();

    const subscribedTeamIds = new Set(rows.filter((id): id is number => typeof id === 'number'));
    const data = selectOverviewShiftOffers({
        eventState,
        leadTeams: updatableLeadTeams.filter(team => subscribedTeamIds.has(team.id)),
        nowMs,
        pending: pending.filter(offer => subscribedTeamIds.has(offer.teamId)),
    });

    if (!data)
        return null;

    return <OverviewShiftOffersCard data={data} eventSlug={event.slug} nowMs={nowMs} />;
}

/**
 * Renders the expandable incoming shift-swap requests card when the viewer has active swap
 * invites waiting for a response.
 */
async function OverviewShiftSwaps(props: {
    context: ScheduleAccessContext;
    enabled: boolean;
}) {
    const { currentTime, event, eventState, user, volunteers } = props.context;
    if (!props.enabled || !eventState)
        return null;

    const teams = eventState.volunteers.getTeams();
    const hasSwapTeam = teams.some(
        team => team.enableShiftSwaps && volunteers.isMemberTeam(team.id));
    if (!hasSwapTeam)
        return null;

    const swaps = await new ShiftSwapStore(event, eventState, currentTime.epochMilliseconds)
        .getPendingIncomingSwaps(user.id);
    if (!swaps.length)
        return null;

    return <OverviewShiftSwapsCard eventSlug={event.slug} swaps={swaps} teams={teams} />;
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
    const [ context, settings ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSettings([
            'schedule-del-a-rie-advies',
            'schedule-del-a-rie-advies-genai',
            'schedule-del-a-rie-advies-time-limit',
            'schedule-enable-scanner',
            'schedule-enable-shift-offers',
            'schedule-enable-shift-swaps',
            'schedule-unseen-shift-warning-hours',
        ]),
    ]);

    return (
        <Page banner={ <MobileEventBanner eventSlug={context.event.slug} /> }>
            <OverviewActions
                context={context}
                scannerEnabled={!!settings['schedule-enable-scanner']} />
            <OverviewShifts context={context} />
            <OverviewShiftSwaps
                context={context}
                enabled={!!settings['schedule-enable-shift-swaps']} />
            <OverviewHelpRequests context={context} />
            <OverviewAnnouncementsSection context={context} />
            <OverviewShiftOffers
                context={context}
                enabled={!!settings['schedule-enable-shift-offers']} />
            <OverviewUnseenShifts
                context={context}
                thresholdHours={
                    settings['schedule-unseen-shift-warning-hours'] ??
                    kDefaultUnseenShiftWarningHours
                } />
            <OverviewBackup context={context} />
            <OverviewVendors context={context} />
            <OverviewResources context={context} />
            <OverviewAdvice
                context={context}
                enabled={!!settings['schedule-del-a-rie-advies']}
                genaiEnabled={!!settings['schedule-del-a-rie-advies-genai']}
                timeLimitMinutes={settings['schedule-del-a-rie-advies-time-limit'] ?? 5} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ event: 'event' });
