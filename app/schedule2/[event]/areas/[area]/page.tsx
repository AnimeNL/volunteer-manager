// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';
import { notFound } from 'next/navigation';

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';

import { Header, HeaderTextSlot } from '../../components/Header';
import { Page, SuspenseReveal } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleListSkeleton } from '../../components/ScheduleListSkeleton';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { formatTimeRange, getLogicalDate, getTimeslotTiming,
    toEventTime } from '../../lib/programTime';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from '../../lib/data/programData';
import { getSchedulePath } from '../../lib/navigationTypes';
import { getScheduleProgram } from '../../lib/data/scheduleProgram';
import { getTicketedActivityIds } from '../../lib/data/ticketData';
import { parsePositiveId, pluralize } from '../../lib/format';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/getScheduleAccess';

/**
 * Loads the resolved program area and its locations for the requested route parameters.
 */
const loadAreaDetail = cache(async (params: Promise<{ area: string; event: string }>) => {
    const { area, event: eventSlug } = await params;
    const areaId = parsePositiveId(area);
    if (!areaId)
        return undefined;

    const { currentTime, event, user } = await requireScheduleAccess(eventSlug);
    const eventState = await getEventState(event);
    const program = eventState ? getScheduleProgram(eventState) : undefined;
    const areaRecord = program?.getArea(areaId);
    if (!program || !areaRecord)
        return undefined;

    const locations = program.getLocations(areaId);
    if (!locations.length)
        return undefined;

    return {
        currentTime,
        event,
        locations,
        name: areaRecord.name,
        program,
        user,
    };
});

/**
 * Authenticates the request behind `<Suspense>` and renders each location's conjoined event list.
 */
async function AreaLocationsContent(props: { params: Promise<{ area: string; event: string }> }) {
    const [ data, listLimit ] = await Promise.all([
        loadAreaDetail(props.params),
        readSetting('schedule-activity-list-limit'),
    ]);
    if (!data)
        notFound();

    const { currentTime, event, locations: programLocations, program, user } = data;
    const [ favouritedActivityIds, ticketedActivityIds ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        getTicketedActivityIds(event),
    ]);

    const maxEvents = listLimit ?? 5;
    const nowMs = currentTime.epochMilliseconds;
    const today = getLogicalDate(currentTime);

    const locations = programLocations
        .map(location => {
            const timeslots = program.getTimeslotsForLocation(location.id);
            const firstSlot = timeslots[0];
            const href = !firstSlot
                ? undefined
                : (timeslots.every(slot => slot.activityId === firstSlot.activityId)
                    ? getSchedulePath(event.slug, `/events/${firstSlot.activityId}`)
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

    return (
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

                            const start = toEventTime(slot.startMs, event.timeZone);
                            const end = toEventTime(slot.endMs, event.timeZone);
                            const timing = getTimeslotTiming(slot.startMs, slot.endMs, nowMs);

                            const sameDay = today.equals(getLogicalDate(start));
                            const trailing = timing.isActive
                                ? `until ${formatDate(end, 'HH:mm')}`
                                : formatTimeRange(start, end, { includeDay: !sameDay });

                            return (
                                <ScheduleListRow
                                    key={slot.id}
                                    favourite={favouritedActivityIds.has(slot.activityId)}
                                    hidden={!activity.visible}
                                    href={getSchedulePath(
                                        event.slug, `/events/${slot.activityId}`)}
                                    progress={timing.progress}
                                    state={timing.state}
                                    ticketed={ticketedActivityIds.has(slot.activityId)}
                                    title={activity.title}
                                    trailing={trailing} />
                            );
                        }) }
                    </ScheduleSection>
                );
            }) }
        </Stack>
    );
}

/**
 * Area detail page listing each location in the area and its active and upcoming program events.
 */
export default function ScheduleAreaPage(props: PageProps<'/schedule2/[event]/areas/[area]'>) {
    return (
        <Page
            header={
                <Header
                    description={
                        <HeaderTextSlot
                            resolve={async () => {
                                const data = await loadAreaDetail(props.params);
                                return data
                                    ? `${pluralize(data.locations.length, 'location')} in this area`
                                    : null;
                            }}
                            width={140} />
                    }
                    icon={ <EventNoteOutlinedIcon /> }
                    title={
                        <HeaderTextSlot
                            resolve={async () => (await loadAreaDetail(props.params))?.name ?? null}
                            width={120} />
                    } />
            }>
            <SuspenseReveal
                fallback={
                    <ScheduleListSkeleton
                        groups={[
                            { rows: [ 150, 140 ], titleWidth: 84, trailingWidth: 72 },
                            { rows: [ 130, 125 ], titleWidth: 112, trailingWidth: 72 },
                            { rows: [ 180, 145, 220 ], titleWidth: 76, trailingWidth: 72 },
                        ]} />
                }>
                <AreaLocationsContent params={props.params} />
            </SuspenseReveal>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ area: 'area' }, 'Events', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
