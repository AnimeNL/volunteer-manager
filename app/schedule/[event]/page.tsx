// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Stack from '@mui/material/Stack';

import type { OverviewAnnouncement } from './overview/OverviewAnnouncements';
import type { OverviewTileId } from './overview/OverviewTiles';
import type { OverviewVendorEntry } from './overview/OverviewVendorCard';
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
import { selectOverviewShiftOffers } from './overview/OverviewShiftOffersSelector';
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
import { selectOverviewUnseenShifts } from './overview/OverviewUnseenShiftsSelector';
import db, { kSubscriptionType, tSubscriptions } from '@lib/database';

import { kAnyTeam } from '@lib/auth/access';
import { kDefaultUnseenShiftWarningHours } from './Constants';

const kVendorTeams = [ 'first-aid', 'security' ] as const;

/** Overview landing page for the event schedule portal. */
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

    const { access, currentTime, event, eventState, hasTimeOffset, user, volunteers } = context;
    const nowMs = currentTime.epochMilliseconds;
    const unseenThresholdHours =
        settings['schedule-unseen-shift-warning-hours'] ?? kDefaultUnseenShiftWarningHours;

    const teams = eventState?.volunteers.getTeams() ?? [];
    const updatableLeadTeams = settings['schedule-enable-shift-offers'] && eventState
        ? volunteers.getLeadTeams().filter(team =>
            access.can('volunteers.schedules', 'update', { event: event.slug, team: team.slug }))
        : [];
    const pendingOffers = updatableLeadTeams.length && eventState
        ? eventState.shifts.getPendingShiftOffers({
            afterMs: nowMs,
            teamIds: new Set(updatableLeadTeams.map(team => team.id)),
        })
        : [];
    const hasSwapTeam = !!settings['schedule-enable-shift-swaps'] &&
        teams.some(team => team.enableShiftSwaps && volunteers.isMemberTeam(team.id));
    const hasVendorAccess = access.can(
        'volunteers.vendor-teams', 'read', { event: event.slug, team: kAnyTeam });

    const [
        dutyBookSummary,
        tileStatus,
        vendorOverview,
        hasKnowledgeBase,
        advice,
        lastSeenByUser,
        subscribedOfferTeamRows,
        pendingSwaps,
        helpRequests,
    ] = await Promise.all([
        new DutyBook(context).getUnreadSummary(),
        getVolunteerOverviewTileStatus(event, user.id),
        hasVendorAccess
            ? new VendorSchedule(event).getTeamsOverview(kVendorTeams, currentTime)
            : undefined,
        hasKnowledgeBaseAccess(context),
        settings['schedule-del-a-rie-advies']
            ? getNardoAdvice(settings['schedule-del-a-rie-advies-time-limit'] ?? 5, currentTime)
            : undefined,
        eventState && volunteers.hasLeadTeams() && unseenThresholdHours > 0
            ? getScheduleLastSeenMap({ dryRun: hasTimeOffset })
            : undefined,
        pendingOffers.length
            ? db.selectFrom(tSubscriptions)
                .where(tSubscriptions.subscriptionUserId.equals(user.id)
                    .and(tSubscriptions.subscriptionType.equals(kSubscriptionType.ShiftOffer))
                    .and(tSubscriptions.subscriptionTypeId.in(
                        updatableLeadTeams.map(team => team.id)))
                    .and(tSubscriptions.subscriptionChannelEmail.equals(true)
                        .or(tSubscriptions.subscriptionChannelNotification.equals(true))
                        .or(tSubscriptions.subscriptionChannelSms.equals(true))
                        .or(tSubscriptions.subscriptionChannelWhatsapp.equals(true))))
                .selectOneColumn(tSubscriptions.subscriptionTypeId)
                .executeSelectMany()
            : [],
        hasSwapTeam && eventState
            ? new ShiftSwapStore(event, eventState, nowMs).getPendingIncomingSwaps(user.id)
            : [],
        access.can('event.help-requests', { event: event.slug })
            ? HelpRequests.getPending(event.id)
            : [],
    ]);

    const dutyBookUnread = dutyBookSummary?.unreadCount ?? 0;
    const dutyBookSubtitle = dutyBookUnread > 0 && dutyBookSummary?.latestUpdatedMs !== undefined
        ? `Updated ${formatShortRelativeTime(dutyBookSummary.latestUpdatedMs, nowMs)}`
        : undefined;
    const arrivalTiles: OverviewTileId[] = [
        ...(tileStatus.ticket && !tileStatus.ticketDismissed ? [ 'ticket' as const ] : []),
        ...(tileStatus.hotelBookings.length > 0 && !tileStatus.hotelDismissed
            ? [ 'hotel' as const ]
            : []),
    ];
    const mainTiles: OverviewTileId[] = [
        ...(settings['schedule-enable-scanner'] ? [ 'scanner' as const ] : []),
        ...(dutyBookSummary ? [ 'duty-book' as const ] : []),
        'events',
        'schedule',
    ];
    const resourceTiles: OverviewTileId[] = [
        ...(hasKnowledgeBase ? [ 'knowledge' as const ] : []),
        'feedback',
    ];

    const shifts = getOverviewShifts(context);
    const backup = new OverviewBackupSelector(context).select();
    const volunteer = eventState?.volunteers.getVolunteer(user.id);
    const memberTeamIds = new Set(volunteer?.participations.map(p => p.teamId));
    const announcements: OverviewAnnouncement[] = [];
    if (volunteer && eventState) {
        for (const team of teams) {
            const message = memberTeamIds.has(team.id) ? team.announcement?.trim() : undefined;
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
        announcements.sort((a, b) =>
            ((b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)) || a.teamName.localeCompare(b.teamName));
    }

    const subscribedTeamIds = new Set(
        subscribedOfferTeamRows.filter((id): id is number => typeof id === 'number'));
    const shiftOffers = eventState && pendingOffers.length
        ? selectOverviewShiftOffers({
            eventState,
            leadTeams: updatableLeadTeams.filter(team => subscribedTeamIds.has(team.id)),
            pending: pendingOffers.filter(offer => subscribedTeamIds.has(offer.teamId)),
        })
        : undefined;
    const unseenShifts = lastSeenByUser
        ? selectOverviewUnseenShifts({
            eventState,
            lastSeenByUser,
            nowMs,
            thresholdHours: unseenThresholdHours,
            viewerUserId: user.id,
            volunteers,
        })
        : undefined;
    const vendorEntries: OverviewVendorEntry[] | undefined = vendorOverview
        ? kVendorTeams.map(team => {
            const data = vendorOverview.get(team)!;
            return { clickable: data.hasSchedule, names: data.activeNames, team };
        })
        : undefined;

    return (
        <Page banner={ <MobileEventBanner eventSlug={event.slug} /> }>
            <Stack spacing={1.25}>
                <OverviewTiles compact eventSlug={event.slug} tiles={arrivalTiles} />
                <OverviewTiles
                    dutyBookSubtitle={dutyBookSubtitle}
                    dutyBookUnread={dutyBookUnread}
                    eventSlug={event.slug}
                    tiles={mainTiles} />
            </Stack>
            { !!shifts?.completed &&
                <OverviewCompletedCard
                    eventName={event.shortName}
                    firstName={user.firstName}
                    summary={shifts.completed} /> }
            { !!shifts && !shifts.completed &&
                <OverviewShiftCard eventSlug={event.slug} shifts={shifts} /> }
            { pendingSwaps.length > 0 &&
                <OverviewShiftSwapsCard
                    eventSlug={event.slug}
                    swaps={pendingSwaps}
                    teams={teams} /> }
            { helpRequests.length > 0 &&
                <OverviewHelpRequestsCard
                    eventSlug={event.slug}
                    nowMs={nowMs}
                    requests={helpRequests} /> }
            { announcements.length > 0 &&
                <OverviewAnnouncements
                    data={{ announcements, showTeamHeaders: memberTeamIds.size > 1 }}
                    updatedLabel={announcements[0].updatedAtMs !== undefined
                        ? formatShortRelativeTime(announcements[0].updatedAtMs, nowMs)
                        : undefined} /> }
            { !!shiftOffers &&
                <OverviewShiftOffersCard
                    data={shiftOffers}
                    eventSlug={event.slug}
                    nowMs={nowMs} /> }
            { !!unseenShifts &&
                <OverviewUnseenShiftsCard data={unseenShifts} eventSlug={event.slug} /> }
            { !!backup &&
                <OverviewBackupCard data={backup} eventSlug={event.slug} /> }
            { !!vendorEntries &&
                <OverviewVendorCard entries={vendorEntries} eventSlug={event.slug} /> }
            <OverviewTiles compact eventSlug={event.slug} tiles={resourceTiles} />
            { !!advice &&
                <NardoAdvice
                    href={settings['schedule-del-a-rie-advies-genai']
                        ? getSchedulePath(event.slug, '/advice')
                        : undefined}>
                    {advice}
                </NardoAdvice> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn({ event: 'event' });
