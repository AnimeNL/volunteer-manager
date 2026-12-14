// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import SensorsOutlinedIcon from '@mui/icons-material/SensorsOutlined';
import Stack from '@mui/material/Stack';

import type { ActiveProgramEntry } from '../activeEvents';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { Header } from '../../components/Header';
import { OngoingEventsDrawer } from './OngoingEventsDrawer';
import { Page } from '../../components/Page';
import { ProgramActivityRow } from '../../events/ProgramActivityRow';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getActiveProgramOverview } from '../activeEvents';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getTicketedActivityIds } from '../../events/eventTicketData';
import { getTimeslotTiming, toEventTime } from '../../lib/programTime';
import { pluralize } from '../../lib/format';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';

function formatHeaderDescription(
    mainCount: number,
    upcomingCount: number,
    ongoingCount: number,
): string {
    const parts: string[] = [];
    if (mainCount > 0)
        parts.push(`${mainCount} active`);
    if (upcomingCount > 0)
        parts.push(`${upcomingCount} starting soon`);
    if (!parts.length && ongoingCount > 0)
        parts.push(`${ongoingCount} ongoing`);

    return parts.length > 0 ? parts.join(' · ') : 'No active events right now';
}

function formatOngoingPreview(entries: ActiveProgramEntry[]): string {
    const preview = entries.slice(0, 3).map(entry => entry.title).join(', ');
    return entries.length > 3 ? `${preview} +${entries.length - 3} more` : preview;
}

function formatMinutesUntil(startMs: number, nowMs: number): string {
    const minutes = Math.max(1, Math.round((startMs - nowMs) / 60_000));
    return `in ${minutes}m`;
}

/**
 * Active events overview page highlighting time-limited events happening now or starting soon,
 * while deprioritising long-running and single-activity spaces into a collapsible drawer.
 */
export default async function ScheduleActiveEventsPage(
    props: PageProps<'/schedule/[event]/areas/active'>)
{
    const { event: eventSlug } = await props.params;
    const { currentTime, event, eventState, user } = await requireScheduleAccess(eventSlug);
    const program = eventState?.scheduleProgram;

    const [ favouritedActivityIds, settings, ticketedActivityIds ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        readSettings([
            'program-ongoing-event-threshold-minutes',
            'schedule-active-include-hidden',
            'schedule-active-include-synthetic',
        ]),
        getTicketedActivityIds(event),
    ]);

    const nowMs = currentTime.epochMilliseconds;
    const overview = program
        ? getActiveProgramOverview(program, nowMs, {
            includeHidden: settings['schedule-active-include-hidden'],
            includeSynthetic: settings['schedule-active-include-synthetic'],
            ongoingThresholdMinutes: settings['program-ongoing-event-threshold-minutes'],
        })
        : { main: [], ongoing: [], upcomingSoon: [] };

    const { main, ongoing, upcomingSoon } = overview;
    const hasAny = main.length > 0 || upcomingSoon.length > 0 || ongoing.length > 0;
    const description = formatHeaderDescription(
        main.length, upcomingSoon.length, ongoing.length);

    return (
        <Page
            header={
                <Header
                    description={description}
                    icon={ <SensorsOutlinedIcon /> }
                    title="Happening now" />
            }>
            { !hasAny &&
                <EmptyStateCard
                    description={
                        `No program events are currently active at ${event.shortName}.`
                    } /> }
            { hasAny &&
                <Stack spacing={2} useFlexGap>
                    { main.length > 0 &&
                        <ScheduleSection title="On right now">
                            { main.map(entry => {
                                const end = toEventTime(entry.endMs, event.timeZone);
                                const timing = getTimeslotTiming(
                                    entry.startMs, entry.endMs, nowMs);

                                return (
                                    <ProgramActivityRow
                                        key={entry.timeslotId}
                                        activityId={entry.activityId}
                                        eventSlug={event.slug}
                                        favourited={favouritedActivityIds.has(entry.activityId)}
                                        hidden={entry.hidden}
                                        progress={timing.progress}
                                        state="active"
                                        subtitle={entry.locationLabel}
                                        ticketed={ticketedActivityIds.has(entry.activityId)}
                                        time={`until ${formatDate(end, 'HH:mm')}`}
                                        title={entry.title} />
                                );
                            }) }
                        </ScheduleSection> }
                    { upcomingSoon.length > 0 &&
                        <ScheduleSection title="Starting in the next 30 min">
                            { upcomingSoon.map(entry => (
                                <ProgramActivityRow
                                    key={entry.timeslotId}
                                    activityId={entry.activityId}
                                    eventSlug={event.slug}
                                    favourited={favouritedActivityIds.has(entry.activityId)}
                                    hidden={entry.hidden}
                                    state="default"
                                    subtitle={entry.locationLabel}
                                    ticketed={ticketedActivityIds.has(entry.activityId)}
                                    time={formatMinutesUntil(entry.startMs, nowMs)}
                                    title={entry.title} />
                            )) }
                        </ScheduleSection> }
                    { ongoing.length > 0 &&
                        <OngoingEventsDrawer
                            defaultExpanded={!main.length && !upcomingSoon.length}
                            subtitle={formatOngoingPreview(ongoing)}
                            title={pluralize(ongoing.length, 'ongoing & all-day space')}>
                            { ongoing.map(entry => {
                                const end = toEventTime(entry.endMs, event.timeZone);

                                return (
                                    <ProgramActivityRow
                                        key={entry.timeslotId}
                                        activityId={entry.activityId}
                                        eventSlug={event.slug}
                                        favourited={favouritedActivityIds.has(entry.activityId)}
                                        hidden={entry.hidden}
                                        state="default"
                                        subtitle={entry.locationLabel}
                                        ticketed={ticketedActivityIds.has(entry.activityId)}
                                        time={`until ${formatDate(end, 'HH:mm')}`}
                                        title={entry.title} />
                                );
                            }) }
                        </OngoingEventsDrawer> }
                </Stack> }
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Happening now', 'Events', { event: 'event' });
