// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import ScheduleOutlinedIcon from '@mui/icons-material/ScheduleOutlined';
import Stack from '@mui/material/Stack';

import type { ActiveProgramEntry } from './activeEvents';
import { AreasViewSwitcher } from './AreasViewSwitcher';
import { Badge } from '../components/Badge';
import { EmptyStateCard } from '../components/EmptyStateCard';
import { EventTickets } from '../events/EventTickets';
import { Header } from '../components/Header';
import { MapLinkButton } from '../components/MapLinkButton';
import { Page } from '../components/Page';
import { ProgrammeSchedule } from './programmeData';
import { ScheduleList, ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { countActiveEventsByArea, formatMinutesUntil, loadActiveProgramOverview }
    from './activeEvents';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getFavouritedActivityIds } from '../lib/favourites';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import { readSetting } from '@lib/Settings';
import { readUserSetting } from '@lib/UserSettings';
import { requireScheduleAccess } from '../lib/access';

function formatActiveSubtitle(
    mainCount: number,
    upcomingCount: number,
    ongoingCount: number): string
{
    const parts: string[] = [];
    if (mainCount > 0)
        parts.push(pluralize(mainCount, 'main event'));
    if (upcomingCount > 0)
        parts.push(`${upcomingCount} starting soon`);
    if (ongoingCount > 0)
        parts.push(`${ongoingCount} ongoing`);

    return parts.join(' · ');
}

function formatStartingSoonSubtitle(
    upcomingSoon: readonly ActiveProgramEntry[],
    nowMs: number): string
{
    const first = upcomingSoon[0];
    const countdown = formatMinutesUntil(first.startMs, nowMs);
    if (upcomingSoon.length === 1)
        return `${first.title} ${countdown}`;

    return `${first.title} ${countdown} (+${upcomingSoon.length - 1} more)`;
}

/**
 * Program areas index page for the schedule portal.
 */
export default async function ScheduleAreasPage(props: PageProps<'/schedule/[event]/areas'>) {
    const { event: eventSlug } = await props.params;
    const { currentTime, event, eventState, user } = await requireScheduleAccess(eventSlug);
    const program = eventState?.scheduleProgram;
    const areas = program?.getAreas() ?? [];
    const nowMs = currentTime.epochMilliseconds;

    const [
        overview,
        favouritedActivityIds,
        ticketedActivityIds,
        ongoingThresholdMinutes,
        storedEventsView,
    ] = await Promise.all([
        loadActiveProgramOverview(program, nowMs),
        getFavouritedActivityIds(event.id, user.id),
        new EventTickets(event).getTicketedActivityIds(),
        readSetting('program-ongoing-event-threshold-minutes'),
        readUserSetting(user.id, 'user-schedule-events-view'),
    ]);

    const defaultView = storedEventsView === 'areas' ? 'areas' : 'program';

    const activeTotal = overview.main.length + overview.ongoing.length;
    const upcomingCount = overview.upcomingSoon.length;
    const hasSpotlight = activeTotal > 0 || upcomingCount > 0;
    const activeCountByArea = countActiveEventsByArea(overview);

    const programmeData = program
        ? new ProgrammeSchedule(program, event.timeZone, nowMs, {
            favouritedActivityIds,
            ongoingThresholdMinutes: ongoingThresholdMinutes ?? undefined,
            ticketedActivityIds,
        }).build()
        : undefined;

    const areaRows = areas.map(area => {
        const locations = program!
            .getLocations(area.id)
            .map(location => location.name);
        const subtitle = locations.length > 2
            ? `${locations.slice(0, 2).join(', ')} and ${locations.length - 2} more…`
            : locations.join(', ');

        const activeCount = activeCountByArea.get(area.id) ?? 0;
        const activeLabel = pluralize(activeCount, 'active event');

        return (
            <ScheduleListRow
                key={area.id}
                chevron
                href={getSchedulePath(event.slug, `/areas/${area.id}`)}
                subtitle={subtitle}
                title={area.name}
                trailing={activeCount > 0 ? (
                    <Badge
                        aria-label={activeLabel}
                        count={activeCount}
                        severity="secondary"
                        surface="card"
                        title={activeLabel} />
                ) : undefined} />
        );
    });

    let description: string;
    if (!program || !areas.length)
        description = 'Nothing scheduled yet';
    else if (activeTotal > 0)
        description = `${pluralize(areas.length, 'area')} · ${activeTotal} active`;
    else if (upcomingCount > 0)
        description = `${pluralize(areas.length, 'area')} · ${upcomingCount} starting soon`;
    else
        description = `${pluralize(areas.length, 'area')} to explore`;

    const areasContent = (
        <>
            { (!program || !areas.length) &&
                <EmptyStateCard
                    description={
                        `No programme areas have been announced for ${event.shortName} yet.`
                    }
                    icon={ <EventNoteOutlinedIcon fontSize="large" /> } /> }
            { !!program && areas.length > 0 && hasSpotlight &&
                <Stack spacing={1.5} useFlexGap>
                    <ScheduleList>
                        { activeTotal > 0 &&
                            <ScheduleListRow
                                chevron
                                href={getSchedulePath(event.slug, '/areas/active')}
                                leading={
                                    <Badge
                                        animation="breathe"
                                        severity="primary"
                                        variant="dot" />
                                }
                                state="active"
                                subtitle={formatActiveSubtitle(
                                    overview.main.length, upcomingCount, overview.ongoing.length)}
                                title="Happening now"
                                trailing={
                                    <Badge
                                        aria-label={pluralize(activeTotal, 'active event')}
                                        count={activeTotal}
                                        severity="primary"
                                        surface="activeRow" />
                                } /> }
                        { activeTotal === 0 &&
                            <ScheduleListRow
                                chevron
                                href={getSchedulePath(event.slug, '/areas/active')}
                                leading={
                                    <ScheduleOutlinedIcon
                                        fontSize="small"
                                        sx={{ color: 'primary.main' }} />
                                }
                                subtitle={
                                    formatStartingSoonSubtitle(overview.upcomingSoon, nowMs)
                                }
                                title="Starting soon"
                                trailing={
                                    <Badge
                                        aria-label={pluralize(upcomingCount, 'event starting soon')}
                                        count={upcomingCount}
                                        severity="secondary"
                                        surface="card" />
                                } /> }
                    </ScheduleList>
                    <ScheduleSection title="Areas" variant="segmented">
                        {areaRows}
                    </ScheduleSection>
                </Stack> }
            { !!program && areas.length > 0 && !hasSpotlight &&
                <ScheduleList variant="segmented">
                    {areaRows}
                </ScheduleList> }
        </>
    );

    return (
        <Page
            header={
                <Header
                    actions={!!event.mapUrl &&
                        <MapLinkButton
                            href={getSchedulePath(event.slug, '/map')}
                            label="View festival map" />}
                    description={description}
                    icon={ <EventNoteOutlinedIcon /> }
                    title="Events" />
            }>
            <AreasViewSwitcher
                areasContent={areasContent}
                defaultView={defaultView}
                eventSlug={event.slug}
                programmeData={programmeData} />
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Events', { event: 'event' });
