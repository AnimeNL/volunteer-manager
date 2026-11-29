// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { notFound } from 'next/navigation';

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';

import type { EventState } from '@lib/event';
import type { EventVolunteerShift } from './eventVolunteers';
import { EventFavouriteButton } from './EventFavouriteButton';
import { EventTicketSalesSection } from './EventTicketSalesSection';
import { EventVolunteersSection } from './EventVolunteersSection';
import { Header, HeaderAsyncSlot, HeaderTextSlot } from '../../components/Header';
import { Page, SuspenseReveal } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleListSkeleton } from '../../components/ScheduleListSkeleton';
import { ScheduleSection } from '../../components/ScheduleSection';
import type { VolunteerAccess } from '../../lib/access';
import { compareTimeslots, formatTimeRange, getTimeslotTiming,
    toEventTime } from '../../lib/programTime';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getEventState } from '@lib/event';
import { getEventTicketSales } from '../../lib/data/ticketData';
import { getFavouritedActivityIds } from '../../lib/data/programData';
import { getSchedulePath } from '../../lib/navigationTypes';
import { getScheduleProgram } from '../../lib/data/scheduleProgram';
import { getVolunteerAccess } from '../../lib/access';
import { parsePositiveId } from '../../lib/format';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';
import { sortEventVolunteerShifts } from './eventVolunteers';

/**
 * Resolves a program activity and its scheduled timeslots from `ScheduleProgram`.
 */
const loadEventDetail = cache(async (params: Promise<{ event: string; id: string }>) => {
    const { event: eventSlug, id } = await params;
    const activityId = parsePositiveId(id);
    if (!activityId)
        return undefined;

    const { event } = await requireScheduleAccess(eventSlug);
    const eventState = await getEventState(event);
    const program = eventState ? getScheduleProgram(eventState) : undefined;
    const activity = program?.getActivity(activityId);
    if (!eventState || !program || !activity)
        return undefined;

    const rawTimeslots = program.getTimeslotsForActivity(activityId);
    if (!rawTimeslots.length)
        return undefined;

    const locationNames = new Set<string>();
    const timeslots = rawTimeslots.map(slot => {
        const locationName = program.getLocation(slot.locationId)?.name ?? '';
        if (locationName)
            locationNames.add(locationName);

        const locationTimeslots = program.getTimeslotsForLocation(slot.locationId);
        const linkToLocation = !locationTimeslots.every(entry => entry.activityId === activityId);

        return {
            endMs: slot.endMs,
            linkToLocation,
            locationId: slot.locationId,
            locationName,
            startMs: slot.startMs,
            timeslotId: slot.id,
        };
    });

    const location = locationNames.size === 0
        ? ''
        : (locationNames.size === 1 ? [ ...locationNames ][0] : 'Multiple locations…');

    return {
        activityId,
        eventState,
        isSynthetic: program.isSyntheticActivity(activityId),
        location,
        timeslots,
        title: activity.title,
    };
});

/**
 * Resolves visible volunteer shift assignments for `activityId`, sorted chronologically.
 */
function resolveEventVolunteerShifts(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    activityId: number,
    timeZone: string,
    nowMs: number): EventVolunteerShift[]
{
    const shifts: EventVolunteerShift[] = [];

    for (const assignment of eventState.shifts.getAssignmentsForActivity(activityId)) {
        if (!volunteerAccess.canSeeShift(assignment.id))
            continue;

        const volunteer = eventState.volunteers.getVolunteer(assignment.userId);
        if (!volunteer)
            continue;

        const start = toEventTime(assignment.startMs, timeZone);
        const end = toEventTime(assignment.endMs, timeZone);
        const { progress, state } = getTimeslotTiming(assignment.startMs, assignment.endMs, nowMs);
        const team = eventState.volunteers.getTeam(assignment.teamId);

        shifts.push({
            canViewVolunteer: volunteerAccess.queryVolunteer(assignment.userId) !== undefined,
            endMs: assignment.endMs,
            id: assignment.id,
            isOwnTeam: volunteerAccess.isMemberTeam(assignment.teamId),
            name: volunteer.name,
            progress,
            startMs: assignment.startMs,
            state,
            teamColour: team?.colourLight,
            time: formatTimeRange(start, end, { includeDay: true }),
            userId: assignment.userId,
        });
    }

    return sortEventVolunteerShifts(shifts);
}

/**
 * Streams the volunteer's favourite toggle button into the page `<Header>` actions.
 */
async function EventFavouriteAction(props: { params: Promise<{ event: string; id: string }> }) {
    const { event: eventSlug } = await props.params;
    const [ { event, user }, data ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        loadEventDetail(props.params),
    ]);
    if (!data)
        return null;

    const favouritedActivityIds = await getFavouritedActivityIds(event.id, user.id);

    return (
        <EventFavouriteButton
            key={data.activityId}
            activityId={data.activityId}
            eventSlug={event.slug}
            initialFavourited={favouritedActivityIds.has(data.activityId)} />
    );
}

/**
 * Authenticates the request behind `<Suspense>` and renders scheduled timeslots and ticket sales
 * for the event.
 */
async function EventContent(props: { params: Promise<{ event: string; id: string }> }) {
    const { event: eventSlug } = await props.params;
    const [ { access, currentTime, event, user }, data, showSales ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        loadEventDetail(props.params),
        readSetting('schedule-show-sales-information'),
    ]);

    if (!data)
        notFound();

    const sales = showSales && !data.isSynthetic
        ? await getEventTicketSales(event, data.activityId, data.title)
        : [];
    const canViewTickets = access.can('event.tickets', 'read', { event: event.slug });

    const nowMs = currentTime.epochMilliseconds;
    const volunteerAccess = await getVolunteerAccess({ access, event, user });
    const volunteerShifts = resolveEventVolunteerShifts(
        data.eventState, volunteerAccess, data.activityId, event.timeZone, nowMs);
    const timeslots = data.timeslots
        .map(row => {
            const start = toEventTime(row.startMs, event.timeZone);
            const end = toEventTime(row.endMs, event.timeZone);
            const { isPast, progress, state } = getTimeslotTiming(row.startMs, row.endMs, nowMs);

            return {
                endMs: row.endMs,
                isPast,
                linkToLocation: row.linkToLocation,
                locationId: row.locationId,
                locationName: row.locationName,
                progress,
                startMs: row.startMs,
                state,
                time: formatTimeRange(start, end, { includeDay: true }),
                timeslotId: row.timeslotId,
            };
        })
        .sort((lhs, rhs) =>
            compareTimeslots(lhs, rhs) ||
            lhs.locationName.localeCompare(rhs.locationName));

    const allPast = timeslots.every(timeslot => timeslot.isPast);

    return (
        <Stack spacing={2} useFlexGap>
            <ScheduleSection muted={allPast} title="Timeslots">
                { timeslots.map(timeslot =>
                    <ScheduleListRow
                        key={timeslot.timeslotId}
                        href={timeslot.linkToLocation
                            ? getSchedulePath(event.slug, `/locations/${timeslot.locationId}`)
                            : undefined}
                        progress={timeslot.progress}
                        state={timeslot.state}
                        title={timeslot.locationName}
                        trailing={timeslot.time} /> ) }
            </ScheduleSection>
            <EventVolunteersSection
                key={data.activityId}
                eventSlug={event.slug}
                shifts={volunteerShifts} />
            <EventTicketSalesSection
                activityId={data.activityId}
                canViewTickets={canViewTickets}
                eventSlug={event.slug}
                sales={sales} />
        </Stack>
    );
}

/**
 * Program event detail page displaying event details and scheduled timeslots.
 */
export default function ScheduleEventPage(props: PageProps<'/schedule2/[event]/events/[id]'>) {
    return (
        <Page
            header={
                <Header
                    actions={
                        <HeaderAsyncSlot
                            fallback={ <Skeleton variant="circular" width={40} height={40} /> }
                            resolve={async () =>
                                <EventFavouriteAction params={props.params} />} />
                    }
                    description={
                        <HeaderTextSlot
                            resolve={async () =>
                                (await loadEventDetail(props.params))?.location ?? null}
                            width={112} />
                    }
                    icon={ <EventNoteOutlinedIcon /> }
                    title={
                        <HeaderTextSlot
                            resolve={async () =>
                                (await loadEventDetail(props.params))?.title ?? null}
                            width={160} />
                    } />
            }>
            <SuspenseReveal
                fallback={
                    <ScheduleListSkeleton
                        groups={[
                            { rows: [ 140, 120 ], titleWidth: 68, trailingWidth: 96 },
                            { rows: [ 124, 148, 132 ], titleWidth: 84, trailingWidth: 108 },
                        ]} />
                }>
                <EventContent params={props.params} />
            </SuspenseReveal>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ activity: 'id' }, 'Events', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
