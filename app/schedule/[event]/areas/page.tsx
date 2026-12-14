// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { MapLinkButton } from '../components/MapLinkButton';
import { Page } from '../components/Page';
import { ScheduleList, ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getActiveProgramOverview } from './activeEvents';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../lib/access';

function formatActiveSubtitle(mainCount: number, ongoingCount: number): string {
    if (mainCount > 0 && ongoingCount > 0)
        return `${pluralize(mainCount, 'main event')} · ${ongoingCount} ongoing`;
    if (mainCount > 0)
        return pluralize(mainCount, 'main event');

    return `${ongoingCount} ongoing`;
}

/**
 * Program areas index page for the schedule portal.
 */
export default async function ScheduleAreasPage(props: PageProps<'/schedule/[event]/areas'>) {
    const { event: eventSlug } = await props.params;
    const { currentTime, event, eventState } = await requireScheduleAccess(eventSlug);
    const program = eventState?.scheduleProgram;
    const areas = program?.getAreas() ?? [];
    const nowMs = currentTime.epochMilliseconds;

    const settings = await readSettings([
        'program-ongoing-event-threshold-minutes',
        'schedule-active-include-hidden',
        'schedule-active-include-synthetic',
    ]);

    const overview = program
        ? getActiveProgramOverview(program, nowMs, {
            includeHidden: settings['schedule-active-include-hidden'],
            includeSynthetic: settings['schedule-active-include-synthetic'],
            ongoingThresholdMinutes: settings['program-ongoing-event-threshold-minutes'],
        })
        : { main: [], ongoing: [], upcomingSoon: [] };

    const activeTotal = overview.main.length + overview.ongoing.length;

    const activeCountByArea = new Map<number, number>();
    for (const slot of program?.getActiveTimeslotsAt(nowMs) ?? []) {
        const location = program?.getLocation(slot.locationId);
        if (location)
            activeCountByArea.set(location.areaId, (activeCountByArea.get(location.areaId) ?? 0) + 1);
    }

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
                    <Tooltip title={activeLabel}>
                        <Chip
                            aria-label={activeLabel}
                            color="secondary"
                            label={activeCount} />
                    </Tooltip>
                ) : undefined} />
        );
    });

    return (
        <Page
            header={
                <Header
                    actions={!!event.mapUrl &&
                        <MapLinkButton
                            href={getSchedulePath(event.slug, '/map')}
                            label="View festival map" />}
                    description="Browse festival areas and scheduled program events."
                    icon={ <EventNoteOutlinedIcon /> }
                    title="Events" />
            }>
            { (!program || !areas.length) &&
                <EmptyStateCard
                    description={
                        `No program areas have been announced for ${event.shortName} yet.`
                    } /> }
            { !!program && areas.length > 0 && activeTotal > 0 &&
                <Stack spacing={2} useFlexGap>
                    <ScheduleList>
                        <ScheduleListRow
                            chevron
                            href={getSchedulePath(event.slug, '/areas/active')}
                            leading={
                                <Box
                                    aria-hidden
                                    sx={{
                                        bgcolor: 'primary.main',
                                        borderRadius: '50%',
                                        flexShrink: 0,
                                        height: 8,
                                        width: 8,
                                    }} />
                            }
                            state="active"
                            subtitle={formatActiveSubtitle(
                                overview.main.length, overview.ongoing.length)}
                            title="Happening now"
                            trailing={
                                <Chip
                                    aria-label={pluralize(activeTotal, 'active event')}
                                    color="primary"
                                    label={activeTotal} />
                            } />
                    </ScheduleList>
                    <ScheduleSection title="Areas" variant="segmented">
                        {areaRows}
                    </ScheduleSection>
                </Stack> }
            { !!program && areas.length > 0 && activeTotal === 0 &&
                <ScheduleList variant="segmented">
                    {areaRows}
                </ScheduleList> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Events', { event: 'event' });
