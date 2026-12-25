// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Box from '@mui/material/Box';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';

import type { AccessControl } from '@lib/auth/access';
import type { EventShiftInstruction } from './EventInstructionsSection';
import type { EventState } from '@lib/event';
import type { EventVolunteerRow } from './EventVolunteersSection';
import type { EventVolunteerShift } from './eventVolunteers';
import type { VolunteerAccess } from '../../lib/access';
import { EventDetailsSection } from './EventDetailsSection';
import { EventFavouriteButton } from './EventFavouriteButton';
import { EventInstructionsSection } from './EventInstructionsSection';
import { EventTicketSalesSection } from './EventTicketSalesSection';
import { EventTickets } from '../EventTickets';
import { EventVolunteersSection } from './EventVolunteersSection';
import { Header } from '../../components/Header';
import { MapLinkButton } from '../../components/MapLinkButton';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { compareTimeslots, formatProgramLocationLabel, formatTimeRange, getTimeslotTiming,
    toEventTime } from '../../lib/programTime';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatHiddenVolunteerHint, selectEventVolunteerWindow, sortEventVolunteerShifts }
    from './eventVolunteers';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getSchedulePath } from '../../lib/navigationTypes';
import { isHttpUrl, parsePositiveId } from '../../lib/format';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';
import db, { tActivities } from '@lib/database';

/**
 * Resolves visible volunteer shift assignments for `activityId`, sorted chronologically.
 */
function resolveEventVolunteerShifts(
    eventState: EventState,
    volunteerAccess: VolunteerAccess,
    eventSlug: string,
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
        const canViewVolunteer = volunteerAccess.queryVolunteer(assignment.userId) !== undefined;

        shifts.push({
            canViewVolunteer,
            endMs: assignment.endMs,
            href: canViewVolunteer
                ? getSchedulePath(eventSlug, `/volunteers/${assignment.userId}`)
                : undefined,
            id: assignment.id,
            isOwnTeam: volunteerAccess.isMemberTeam(assignment.teamId),
            name: volunteer.name,
            progress,
            startMs: assignment.startMs,
            state,
            teamColour: team?.colourLight,
            teamColourDark: team?.colourDark,
            teamName: team?.name,
            time: formatTimeRange(start, end, { includeDay: true }),
            userId: assignment.userId,
        });
    }

    return sortEventVolunteerShifts(shifts);
}

/**
 * Resolves visible and editable shift instructions for `activityId`, prioritising the viewer's
 * own team(s) first.
 */
function resolveEventShiftInstructions(
    eventState: EventState,
    access: AccessControl,
    volunteerAccess: VolunteerAccess,
    eventSlug: string,
    activityId: number): EventShiftInstruction[]
{
    const instructions: (EventShiftInstruction & { isOwnTeam: boolean })[] = [];

    for (const shift of eventState.scheduleProgram.getShiftsForActivity(activityId)) {
        const team = eventState.volunteers.getTeam(shift.teamId);
        if (!team)
            continue;

        const canEdit = access.can('volunteers.shifts', 'update', {
            event: eventSlug,
            team: team.slug,
        });

        if (!canEdit && !volunteerAccess.canSeeTeam(shift.teamId))
            continue;

        instructions.push({
            canEdit,
            description: shift.description?.trim() || undefined,
            isOwnTeam: volunteerAccess.isMemberTeam(shift.teamId),
            shiftId: shift.id,
            shiftName: shift.name,
            teamColour: team.colourLight,
            teamColourDark: team.colourDark,
            teamId: team.id,
            teamName: team.name,
        });
    }

    instructions.sort((lhs, rhs) => {
        if (lhs.isOwnTeam !== rhs.isOwnTeam)
            return lhs.isOwnTeam ? -1 : 1;

        return lhs.teamName.localeCompare(rhs.teamName) ||
            lhs.shiftName.localeCompare(rhs.shiftName);
    });

    return instructions.map(({ isOwnTeam: _, ...entry }) => entry);
}

/**
 * Program event detail page displaying event details and scheduled timeslots.
 */
export default async function ScheduleEventPage(
    props: PageProps<'/schedule/[event]/events/[id]'>)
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
    const [ favouritedActivityIds, sales, activityDetails ] = await Promise.all([
        !isSynthetic ? getFavouritedActivityIds(event.id, user.id) : new Set<number>(),
        showSales && !isSynthetic
            ? new EventTickets(event).getSales(activityId, activity.title)
            : [],
        !isSynthetic
            ? db.selectFrom(tActivities)
                .where(tActivities.activityId.equals(activityId)
                    .and(tActivities.activityDeleted.isNull()))
                .select({
                    adultsOnly: tActivities.activityTypeAdultsOnly,
                    description: tActivities.activityDescription,
                    descriptionWeb: tActivities.activityDescriptionWeb,
                    maxVisitors: tActivities.activityMaxVisitors,
                    url: tActivities.activityUrl,
                })
                .executeSelectNoneOrOne()
            : undefined,
    ]);

    const nowMs = currentTime.epochMilliseconds;
    const locationLabels = new Set<string>();
    const mappedLocationIds = new Set<number>();
    const timeslots = rawTimeslots
        .map(slot => {
            const locationRecord = program.getLocation(slot.locationId);
            const locationLabel = formatProgramLocationLabel(program, slot.locationId);
            if (locationLabel)
                locationLabels.add(locationLabel);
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
                locationName: locationRecord?.name ?? '',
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

    const location = locationLabels.size === 0
        ? ''
        : (locationLabels.size === 1 ? [ ...locationLabels ][0] : 'Multiple locations…');
    const description =
        activityDetails?.description?.trim() || activityDetails?.descriptionWeb?.trim() ||
        undefined;
    const websiteUrl = isHttpUrl(activityDetails?.url) ? activityDetails.url : undefined;

    const mapHref = event.mapUrl && mappedLocationIds.size > 0
        ? getSchedulePath(
            event.slug,
            mappedLocationIds.size === 1
                ? `/map?location=${[ ...mappedLocationIds ][0]}`
                : `/map?event=${activityId}`)
        : undefined;

    const canViewTickets = access.can('event.tickets', 'read', { event: event.slug });
    const shiftInstructions = resolveEventShiftInstructions(
        eventState, access, volunteerAccess, event.slug, activityId);
    const volunteerShifts = resolveEventVolunteerShifts(
        eventState, volunteerAccess, event.slug, activityId, event.timeZone, nowMs);
    const volunteerWindow = selectEventVolunteerWindow(volunteerShifts, /* expanded= */ false);
    const allVolunteersPast = volunteerShifts.every(shift => shift.state === 'past');
    const focusedVolunteerIds = volunteerWindow.hasOverflow
        ? new Set(volunteerWindow.visible.map(shift => shift.id))
        : undefined;
    const volunteerRows: EventVolunteerRow[] = volunteerShifts.map(shift => ({
        focused: focusedVolunteerIds?.has(shift.id),
        href: shift.href,
        id: shift.id,
        name: shift.name,
        progress: shift.progress,
        state: shift.state,
        teamColour: shift.teamColour,
        teamColourDark: shift.teamColourDark,
        teamName: shift.teamName,
        time: shift.time,
    }));
    const hiddenVolunteersHint = volunteerWindow.hasOverflow
        ? formatHiddenVolunteerHint(
            volunteerWindow.hiddenEarlier,
            volunteerWindow.hiddenActive,
            volunteerWindow.hiddenLater)
        : '';
    const allPast = timeslots.every(timeslot => timeslot.isPast);
    const headerDescription = activityDetails?.adultsOnly ? (
        <>
            { !!location && `${location} · ` }
            <Box component="span" sx={{ color: 'error.main', fontWeight: 500 }}>
                18+
            </Box>
        </>
    ) : location;

    let hiddenBanner: React.ReactNode;
    if (!activity.visible) {
        const bannerTitle = isSynthetic
            ? 'Internal volunteer shift'
            : 'Hidden from the public programme';
        const bannerBody = isSynthetic
            ? 'Not listed on the public festival programme.'
            : 'Don’t share this event or its times with visitors.';

        hiddenBanner = (
            <Alert icon={ <VisibilityOffOutlinedIcon fontSize="small" /> } severity="warning">
                <AlertTitle>{bannerTitle}</AlertTitle>
                {bannerBody}
            </Alert>
        );
    }

    const headerActions = !isSynthetic || !!mapHref
        ? (
            <>
                { !isSynthetic &&
                    <EventFavouriteButton
                        key={activityId}
                        activityId={activityId}
                        eventSlug={event.slug}
                        initialFavourited={favouritedActivityIds.has(activityId)} /> }
                { !!mapHref &&
                    <MapLinkButton href={mapHref} label="Show on map" /> }
            </>
        )
        : undefined;

    return (
        <Page
            header={
                <Header
                    actions={headerActions}
                    description={headerDescription}
                    icon={
                        activity.visible
                            ? <EventNoteOutlinedIcon />
                            : <VisibilityOffOutlinedIcon />
                    }
                    title={activity.title} />
            }>
            <Stack spacing={2} useFlexGap>
                {hiddenBanner}
                <ScheduleSection muted={allPast} title="Timeslots">
                    { timeslots.map(timeslot =>
                        <ScheduleListRow
                            key={timeslot.timeslotId}
                            chevron={timeslot.linkToLocation}
                            href={timeslot.linkToLocation
                                ? getSchedulePath(event.slug, `/locations/${timeslot.locationId}`)
                                : undefined}
                            progress={timeslot.progress}
                            state={timeslot.state}
                            title={timeslot.locationName}
                            trailing={timeslot.time} /> ) }
                </ScheduleSection>
                <EventTicketSalesSection
                    activityId={activityId}
                    canViewTickets={canViewTickets}
                    eventSlug={event.slug}
                    sales={sales} />
                <EventDetailsSection
                    key={activityId}
                    adultsOnly={activityDetails?.adultsOnly}
                    description={description}
                    maxVisitors={activityDetails?.maxVisitors}
                    url={websiteUrl} />
                <EventInstructionsSection
                    eventSlug={event.slug}
                    eventTitle={activity.title}
                    instructions={shiftInstructions} />
                { volunteerRows.length > 0 &&
                    <EventVolunteersSection
                        key={activityId}
                        allPast={allVolunteersPast}
                        hiddenHint={hiddenVolunteersHint}
                        shifts={volunteerRows}
                        totalHidden={volunteerWindow.totalHidden} /> }
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ activity: 'id' }, 'Events', { event: 'event' });
