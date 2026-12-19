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
import { TooltipIconWrapper } from '@components/TooltipIconWrapper';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { getSchedulePath } from '../lib/navigationTypes';
import { loadActiveProgramOverview } from './activeEvents';
import { pluralize } from '../lib/format';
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

    const overview = await loadActiveProgramOverview(program, nowMs);
    const activeTotal = overview.main.length + overview.ongoing.length;

    const activeCountByArea = new Map<number, number>();
    for (const entry of overview.main)
        activeCountByArea.set(entry.areaId, (activeCountByArea.get(entry.areaId) ?? 0) + 1);
    for (const entry of overview.ongoing)
        activeCountByArea.set(entry.areaId, (activeCountByArea.get(entry.areaId) ?? 0) + 1);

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
                        <TooltipIconWrapper>
                            <Chip
                                aria-label={activeLabel}
                                color="secondary"
                                label={activeCount} />
                        </TooltipIconWrapper>
                    </Tooltip>
                ) : undefined} />
        );
    });

    let description: string;
    if (!program || !areas.length)
        description = 'Nothing scheduled yet';
    else if (activeTotal > 0)
        description = `${pluralize(areas.length, 'area')} · ${activeTotal} active`;
    else
        description = `${pluralize(areas.length, 'area')} to explore`;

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
            { (!program || !areas.length) &&
                <EmptyStateCard
                    description={
                        `No programme areas have been announced for ${event.shortName} yet.`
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
