// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';

import { Header } from '../../components/Header';
import { MapLinkButton } from '../../components/MapLinkButton';
import { Page } from '../../components/Page';
import { ProgramActivityRow } from '../../events/ProgramActivityRow';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { formatTimeRange, getLogicalDate, getTimeslotTiming,
    resolveTimeWithLogicalDay } from '../../lib/programTime';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getSchedulePath } from '../../lib/navigationTypes';
import { getTicketedActivityIds } from '../../events/eventTicketData';
import { parsePositiveId, pluralize } from '../../lib/format';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Area detail page listing each location in the area and its active and upcoming program events.
 */
export default async function ScheduleAreaPage(
    props: PageProps<'/schedule2/[event]/areas/[area]'>)
{
    const { area, event: eventSlug } = await props.params;
    const areaId = parsePositiveId(area);
    if (!areaId)
        notFound();

    const { currentTime, event, eventState, user } = await requireScheduleAccess(eventSlug);
    const program = eventState?.scheduleProgram;
    const areaRecord = program?.getArea(areaId);
    if (!program || !areaRecord)
        notFound();

    const programLocations = program.getLocations(areaId);
    if (!programLocations.length)
        notFound();

    const [ favouritedActivityIds, listLimit, ticketedActivityIds ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        readSetting('schedule-activity-list-limit'),
        getTicketedActivityIds(event),
    ]);

    const maxEvents = listLimit ?? 5;
    const nowMs = currentTime.epochMilliseconds;
    const today = getLogicalDate(currentTime);

    const locations = programLocations
        .map(location => {
            const timeslots = program.getTimeslotsForLocation(location.id);
            const singleActivityId = program.getSingleActivityForLocation(location.id);
            const href = !timeslots.length
                ? undefined
                : (singleActivityId !== undefined
                    ? getSchedulePath(event.slug, `/events/${singleActivityId}`)
                    : getSchedulePath(event.slug, `/locations/${location.id}`));

            const active = timeslots
                .filter(slot => slot.startMs <= nowMs && slot.endMs > nowMs)
                .sort((lhs, rhs) => lhs.endMs - rhs.endMs);
            const upcoming = timeslots
                .filter(slot => slot.startMs > nowMs)
                .sort((lhs, rhs) => lhs.startMs - rhs.startMs);

            const remainingSlots = Math.max(0, maxEvents - active.length);
            return {
                events: [ ...active, ...upcoming.slice(0, remainingSlots) ],
                href,
                id: location.id,
                name: location.name,
            };
        })
        .sort((lhs, rhs) =>
            Number(!lhs.events.length) - Number(!rhs.events.length) ||
            lhs.name.localeCompare(rhs.name));

    const hasAreaMap = Boolean(event.mapUrl && areaRecord.polygon);

    return (
        <Page
            header={
                <Header
                    actions={hasAreaMap ? (
                        <MapLinkButton
                            href={getSchedulePath(event.slug, `/map?area=${areaRecord.id}`)}
                            label="Show area on map" />
                    ) : undefined}
                    description={`${pluralize(programLocations.length, 'location')} in this area`}
                    icon={ <EventNoteOutlinedIcon /> }
                    title={areaRecord.name} />
            }>
            <Stack spacing={2} useFlexGap>
                { locations.map(location => {
                    const isEmpty = !location.events.length;

                    return (
                        <ScheduleSection
                            key={location.id}
                            actionLabel={location.href ? 'Full schedule' : undefined}
                            href={location.href}
                            muted={isEmpty}
                            title={location.name}>
                            { isEmpty &&
                                <ScheduleListRow title="No upcoming events" /> }
                            { location.events.map(slot => {
                                const activity = program.getActivity(slot.activityId);
                                if (!activity)
                                    return null;

                                const { sameLogicalDay, time: start } = resolveTimeWithLogicalDay(
                                    slot.startMs, today, event.timeZone);
                                const { time: end } = resolveTimeWithLogicalDay(
                                    slot.endMs, today, event.timeZone);
                                const timing = getTimeslotTiming(slot.startMs, slot.endMs, nowMs);

                                const trailing = timing.isActive
                                    ? `until ${formatDate(end, 'HH:mm')}`
                                    : formatTimeRange(start, end, { includeDay: !sameLogicalDay });

                                return (
                                    <ProgramActivityRow
                                        key={slot.id}
                                        activityId={slot.activityId}
                                        eventSlug={event.slug}
                                        favourited={favouritedActivityIds.has(slot.activityId)}
                                        hidden={!activity.visible}
                                        progress={timing.progress}
                                        state={timing.state}
                                        ticketed={ticketedActivityIds.has(slot.activityId)}
                                        time={trailing}
                                        title={activity.title} />
                                );
                            }) }
                        </ScheduleSection>
                    );
                }) }
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ area: 'area' }, 'Events', { event: 'event' });
