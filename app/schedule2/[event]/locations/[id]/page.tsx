// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound, redirect } from 'next/navigation';

import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';

import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { FavouriteStatusIcon, HiddenStatusIcon,
    TicketedStatusIcon } from '../../components/ScheduleRowPrimitives';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatTimeRange, getTimeslotTiming, groupEntriesByDay,
    toEventTime } from '../../lib/programTime';
import { getEventState } from '@lib/event';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getSchedulePath } from '../../lib/navigationTypes';
import { getTicketedActivityIds } from '../../events/eventTicketData';
import { parsePositiveId } from '../../lib/format';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Location detail page listing scheduled program events grouped by festival day.
 * Redirects directly to the event page when the location only hosts a single event.
 */
export default async function ScheduleLocationPage(
    props: PageProps<'/schedule2/[event]/locations/[id]'>)
{
    const { event: eventSlug, id } = await props.params;
    const locationId = parsePositiveId(id);
    if (!locationId)
        notFound();

    const { currentTime, event, user } = await requireScheduleAccess(eventSlug);
    const eventState = await getEventState(event);
    const program = eventState?.scheduleProgram;
    const location = program?.getLocation(locationId);
    const area = location ? program?.getArea(location.areaId) : undefined;
    if (!program || !location || !area)
        notFound();

    const timeslots = program.getTimeslotsForLocation(locationId);
    if (!timeslots.length)
        notFound();

    const singleActivityId = program.getSingleActivityForLocation(locationId);
    if (singleActivityId !== undefined)
        redirect(getSchedulePath(event.slug, `/events/${singleActivityId}`));

    const [ favouritedActivityIds, ticketedActivityIds ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        getTicketedActivityIds(event),
    ]);

    const nowMs = currentTime.epochMilliseconds;
    const entries = [];

    for (const slot of timeslots) {
        const activity = program.getActivity(slot.activityId);
        if (!activity)
            continue;

        const start = toEventTime(slot.startMs, event.timeZone);
        const end = toEventTime(slot.endMs, event.timeZone);
        const { isPast, progress, state } = getTimeslotTiming(slot.startMs, slot.endMs, nowMs);

        entries.push({
            activityId: slot.activityId,
            endMs: slot.endMs,
            hidden: !activity.visible,
            isPast,
            progress,
            startMs: slot.startMs,
            state,
            time: formatTimeRange(start, end),
            timeslotId: slot.id,
            title: activity.title,
        });
    }

    const days = groupEntriesByDay(entries, event.timeZone);

    return (
        <Page
            header={
                <Header
                    description={area.name}
                    icon={ <PlaceOutlinedIcon /> }
                    title={location.name} />
            }>
            <Stack spacing={2} useFlexGap>
                { days.map(day => (
                    <ScheduleSection
                        key={day.dateKey}
                        muted={day.isPast}
                        showPastDivider={day.showPastDivider}
                        title={day.label}>
                        { day.entries.map(programEvent => {
                            const isFavourite =
                                favouritedActivityIds.has(programEvent.activityId);
                            const isTicketed = ticketedActivityIds.has(programEvent.activityId);

                            return (
                                <ScheduleListRow
                                    key={programEvent.timeslotId}
                                    badge={programEvent.hidden
                                        ? <HiddenStatusIcon state={programEvent.state} />
                                        : undefined}
                                    href={getSchedulePath(
                                        event.slug, `/events/${programEvent.activityId}`)}
                                    progress={programEvent.progress}
                                    state={programEvent.state}
                                    striped={programEvent.hidden}
                                    title={programEvent.title}
                                    trailing={programEvent.time}
                                    trailingAdornment={(isFavourite || isTicketed)
                                        ? <>
                                            { isFavourite &&
                                                <FavouriteStatusIcon state={programEvent.state} /> }
                                            { isTicketed &&
                                                <TicketedStatusIcon state={programEvent.state} /> }
                                        </>
                                        : undefined} />
                            );
                        }) }
                    </ScheduleSection>
                )) }
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ location: 'id' }, 'Events', { event: 'event' });
