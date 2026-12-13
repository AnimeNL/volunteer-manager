// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';

import type { EventState } from '@lib/event';
import type { EventVolunteerShift } from './eventVolunteers';
import type { VolunteerAccess } from '../../lib/access';
import { EventFavouriteButton } from './EventFavouriteButton';
import { EventTicketSalesSection } from './EventTicketSalesSection';
import { EventVolunteersSection } from './EventVolunteersSection';
import { Header } from '../../components/Header';
import { MapLinkButton } from '../../components/MapLinkButton';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { compareTimeslots, formatTimeRange, getTimeslotTiming,
    toEventTime } from '../../lib/programTime';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getEventTicketSales } from '../eventTicketData';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getSchedulePath } from '../../lib/navigationTypes';
import { parsePositiveId } from '../../lib/format';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import { sortEventVolunteerShifts } from './eventVolunteers';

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
    const assignments = eventState.scheduleProgram.getAssignmentsForActivity(activityId);

    for (const assignment of assignments) {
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
 * Program event detail page displaying event details and scheduled timeslots.
 */
export default async function ScheduleEventPage(
    props: PageProps<'/schedule2/[event]/events/[id]'>)
{
    const { event: eventSlug, id } = await props.params;
    const activityId = parsePositiveId(id);
    if (!activityId)
        notFound();

    const [ { access, currentTime, event, eventState, user, volunteers: volunteerAccess },
        showSales ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSetting('schedule-show-sales-information'),
    ]);

    const program = eventState?.scheduleProgram;
    const activity = program?.getActivity(activityId);
    if (!eventState || !program || !activity)
        notFound();

    const rawTimeslots = program.getTimeslotsForActivity(activityId);
    if (!rawTimeslots.length)
        notFound();

    const isSynthetic = program.isSyntheticActivity(activityId);
    const [ favouritedActivityIds, sales ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        showSales && !isSynthetic ? getEventTicketSales(event, activityId, activity.title) : [],
    ]);

    const nowMs = currentTime.epochMilliseconds;
    const locationNames = new Set<string>();
    const mappedLocationIds = new Set<number>();
    const timeslots = rawTimeslots
        .map(slot => {
            const locationRecord = program.getLocation(slot.locationId);
            const locationName = locationRecord?.name ?? '';
            if (locationName)
                locationNames.add(locationName);
            if (locationRecord?.polygon)
                mappedLocationIds.add(slot.locationId);

            const linkToLocation =
                program.getSingleActivityForLocation(slot.locationId) !== activityId;

            const start = toEventTime(slot.startMs, event.timeZone);
            const end = toEventTime(slot.endMs, event.timeZone);
            const { isPast, progress, state } = getTimeslotTiming(slot.startMs, slot.endMs, nowMs);

            return {
                endMs: slot.endMs,
                isPast,
                linkToLocation,
                locationId: slot.locationId,
                locationName,
                progress,
                startMs: slot.startMs,
                state,
                time: formatTimeRange(start, end, { includeDay: true }),
                timeslotId: slot.id,
            };
        })
        .sort((lhs, rhs) =>
            compareTimeslots(lhs, rhs) ||
            lhs.locationName.localeCompare(rhs.locationName));

    const location = locationNames.size === 0
        ? ''
        : (locationNames.size === 1 ? [ ...locationNames ][0] : 'Multiple locations…');

    const mapHref = event.mapUrl && mappedLocationIds.size > 0
        ? getSchedulePath(
            event.slug,
            mappedLocationIds.size === 1
                ? `/map?location=${[ ...mappedLocationIds ][0]}`
                : `/map?event=${activityId}`)
        : undefined;

    const canViewTickets = access.can('event.tickets', 'read', { event: event.slug });
    const volunteerShifts = resolveEventVolunteerShifts(
        eventState, volunteerAccess, activityId, event.timeZone, nowMs);
    const allPast = timeslots.every(timeslot => timeslot.isPast);

    return (
        <Page
            header={
                <Header
                    actions={
                        <>
                            <EventFavouriteButton
                                key={activityId}
                                activityId={activityId}
                                eventSlug={event.slug}
                                initialFavourited={favouritedActivityIds.has(activityId)} />
                            { !!mapHref &&
                                <MapLinkButton href={mapHref} label="Show on map" /> }
                        </>
                    }
                    description={location}
                    icon={ <EventNoteOutlinedIcon /> }
                    title={activity.title} />
            }>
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
                    key={activityId}
                    eventSlug={event.slug}
                    shifts={volunteerShifts} />
                <EventTicketSalesSection
                    activityId={activityId}
                    canViewTickets={canViewTickets}
                    eventSlug={event.slug}
                    sales={sales} />
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ activity: 'id' }, 'Events', { event: 'event' });
