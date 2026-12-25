// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { notFound, redirect } from 'next/navigation';

import Box from '@mui/material/Box';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MuiLink from '@mui/material/Link';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import Stack from '@mui/material/Stack';

import { EventTickets } from '../../events/EventTickets';
import { Header } from '../../components/Header';
import { MapLinkButton } from '../../components/MapLinkButton';
import { Page } from '../../components/Page';
import { ProgramActivityRow } from '../../events/ProgramActivityRow';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatTimeRange, getTimeslotTiming, groupEntriesByDay,
    toEventTime } from '../../lib/programTime';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getSchedulePath } from '../../lib/navigationTypes';
import { parsePositiveId } from '../../lib/format';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Location detail page listing scheduled program events grouped by festival day.
 * Redirects directly to the event page when the location only hosts a single event.
 */
export default async function ScheduleLocationPage(
    props: PageProps<'/schedule/[event]/locations/[id]'>)
{
    const { event: eventSlug, id } = await props.params;
    const locationId = parsePositiveId(id);
    if (!locationId)
        notFound();

    const { currentTime, event, eventState, user } = await requireScheduleAccess(eventSlug);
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
        new EventTickets(event).getTicketedActivityIds(),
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
    const hasLocationMap = Boolean(event.mapUrl && location.polygon);

    return (
        <Page
            header={
                <Header
                    actions={hasLocationMap &&
                        <MapLinkButton
                            href={getSchedulePath(event.slug, `/map?location=${location.id}`)}
                            label="Show location on map" />}
                    description={
                        <MuiLink
                            color="primary"
                            component={Link}
                            href={getSchedulePath(event.slug, `/areas/${area.id}`)}
                            sx={{
                                alignItems: 'center',
                                display: 'inline-flex',
                                fontWeight: 500,
                                gap: 0.25,
                                maxWidth: '100%',
                                verticalAlign: 'bottom',
                                '&:hover > span': {
                                    textDecoration: 'underline',
                                },
                            }}
                            underline="hover">
                            <Box
                                component="span"
                                sx={{
                                    minWidth: 0,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}>
                                {area.name}
                            </Box>
                            <ChevronRightIcon
                                fontSize="inherit"
                                sx={{ flexShrink: 0 }} />
                        </MuiLink>
                    }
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
                        { day.entries.map(programEvent => (
                            <ProgramActivityRow
                                key={programEvent.timeslotId}
                                activityId={programEvent.activityId}
                                eventSlug={event.slug}
                                favourited={favouritedActivityIds.has(programEvent.activityId)}
                                hidden={programEvent.hidden}
                                progress={programEvent.progress}
                                state={programEvent.state}
                                ticketed={ticketedActivityIds.has(programEvent.activityId)}
                                time={programEvent.time}
                                title={programEvent.title} />
                        )) }
                    </ScheduleSection>
                )) }
            </Stack>
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn({ location: 'id' }, 'Events', { event: 'event' });
