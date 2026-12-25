// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import SensorsOutlinedIcon from '@mui/icons-material/SensorsOutlined';
import Stack from '@mui/material/Stack';

import type { ActiveProgramEntry } from '../activeEvents';
import { CollapsibleCard } from '../../components/CollapsibleCard';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { EventTickets } from '../../events/EventTickets';
import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { ProgramActivityRow } from '../../events/ProgramActivityRow';
import { ScheduleSection } from '../../components/ScheduleSection';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { formatMinutesUntil, loadActiveProgramOverview } from '../activeEvents';
import { getFavouritedActivityIds } from '../../lib/favourites';
import { getTimeslotTiming, toEventTime } from '../../lib/programTime';
import { pluralize } from '../../lib/format';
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

    const nowMs = currentTime.epochMilliseconds;
    const [ favouritedActivityIds, overview, ticketedActivityIds ] = await Promise.all([
        getFavouritedActivityIds(event.id, user.id),
        loadActiveProgramOverview(program, nowMs),
        new EventTickets(event).getTicketedActivityIds(),
    ]);

    const renderActivityRow = (
        entry: ActiveProgramEntry,
        time: string,
        state: 'active' | 'default' = 'default',
        progress?: number,
    ) => (
        <ProgramActivityRow
            key={entry.timeslotId}
            activityId={entry.activityId}
            eventSlug={event.slug}
            favourited={favouritedActivityIds.has(entry.activityId)}
            hidden={entry.hidden}
            progress={progress}
            state={state}
            subtitle={entry.locationLabel}
            ticketed={ticketedActivityIds.has(entry.activityId)}
            time={time}
            title={entry.title} />
    );

    const { main, ongoing, upcomingSoon } = overview;
    const hasAny = main.length > 0 || upcomingSoon.length > 0 || ongoing.length > 0;
    const startingSoonOnly = !main.length && !ongoing.length && upcomingSoon.length > 0;
    const description = formatHeaderDescription(
        main.length, upcomingSoon.length, ongoing.length);

    return (
        <Page
            header={
                <Header
                    description={description}
                    icon={
                        startingSoonOnly
                            ? <ScheduleOutlinedIcon />
                            : <SensorsOutlinedIcon />
                    }
                    title={startingSoonOnly ? 'Starting soon' : 'Happening now'} />
            }>
            { !hasAny &&
                <EmptyStateCard
                    description={
                        `No programme events are currently active at ${event.shortName}.`
                    }
                    icon={ <SensorsOutlinedIcon fontSize="large" /> } /> }
            { hasAny &&
                <Stack spacing={2} useFlexGap>
                    { main.length > 0 &&
                        <ScheduleSection title="On right now">
                            { main.map(entry => {
                                const end = toEventTime(entry.endMs, event.timeZone);
                                const timing = getTimeslotTiming(
                                    entry.startMs, entry.endMs, nowMs);

                                return renderActivityRow(
                                    entry,
                                    `until ${formatDate(end, 'HH:mm')}`,
                                    'active',
                                    timing.progress);
                            }) }
                        </ScheduleSection> }
                    { upcomingSoon.length > 0 &&
                        <ScheduleSection title="Starting in the next 30 min">
                            { upcomingSoon.map(entry =>
                                renderActivityRow(
                                    entry, formatMinutesUntil(entry.startMs, nowMs))) }
                        </ScheduleSection> }
                    { ongoing.length > 0 &&
                        <CollapsibleCard
                            defaultExpanded={!main.length && !upcomingSoon.length}
                            subtitle={formatOngoingPreview(ongoing)}
                            surface="muted"
                            title={pluralize(ongoing.length, 'ongoing & all-day space')}>
                            <Box sx={{
                                '& > *:not(:first-child)': {
                                    borderColor: 'divider',
                                    borderTop: 1,
                                },
                            }}>
                                { ongoing.map(entry =>
                                    renderActivityRow(
                                        entry,
                                        `until ${formatDate(
                                            toEventTime(entry.endMs, event.timeZone), 'HH:mm')}`)) }
                            </Box>
                        </CollapsibleCard> }
                </Stack> }
        </Page>
    );
}

export const generateMetadata =
    createScheduleMetadataFn('Happening now', 'Events', { event: 'event' });
