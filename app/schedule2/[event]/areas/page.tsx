// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Chip from '@mui/material/Chip';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import Tooltip from '@mui/material/Tooltip';

import { EmptyStateCard } from '../components/EmptyStateCard';
import { Header } from '../components/Header';
import { MapLinkButton } from '../components/MapLinkButton';
import { Page } from '../components/Page';
import { ScheduleList, ScheduleListRow } from '../components/ScheduleList';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getSchedulePath } from '../lib/navigationTypes';
import { pluralize } from '../lib/format';
import { requireScheduleAccess } from '../lib/access';

/**
 * Program areas index page for the schedule portal.
 */
export default async function ScheduleAreasPage(props: PageProps<'/schedule2/[event]/areas'>) {
    const { event: eventSlug } = await props.params;
    const { currentTime, event, eventState } = await requireScheduleAccess(eventSlug);
    const program = eventState?.scheduleProgram;
    const areas = program?.getAreas() ?? [];
    const nowMs = currentTime.epochMilliseconds;
    const activeCountByArea = new Map<number, number>();
    for (const slot of program?.getActiveTimeslotsAt(nowMs) ?? []) {
        const location = program?.getLocation(slot.locationId);
        if (location)
            activeCountByArea.set(location.areaId, (activeCountByArea.get(location.areaId) ?? 0) + 1);
    }

    return (
        <Page
            header={
                <Header
                    actions={event.mapUrl ? (
                        <MapLinkButton
                            href={getSchedulePath(event.slug, '/map')}
                            label="View festival map" />
                    ) : undefined}
                    description="Browse festival areas and scheduled program events."
                    icon={ <EventNoteOutlinedIcon /> }
                    title="Events" />
            }>
            { (!program || !areas.length) &&
                <EmptyStateCard
                    description={
                        `No program areas have been announced for ${event.shortName} yet.`
                    } /> }
            { !!program && areas.length > 0 &&
                <ScheduleList variant="segmented">
                    { areas.map(area => {
                        const locations = program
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
                    }) }
                </ScheduleList> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Events', { event: 'event' });
