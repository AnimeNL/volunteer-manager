// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Link from '@app/LinkProxy';
import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import Stack from '@mui/material/Stack';

import { ClaimShiftButton } from './ClaimShiftButton';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { Header } from '../../components/Header';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamDot } from '../../components/TeamDot';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getOpenShiftsData } from './openShiftsData';
import { getSchedulePath } from '../../lib/navigationTypes';
import { readSetting } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';

import { kPillBorderRadius } from '../../Constants';

/**
 * Day-grouped list of future open shifts available for the signed-in volunteer to claim.
 */
export default async function OpenShiftsPage(props: PageProps<'/schedule/[event]/schedule/open'>) {
    const { event: eventSlug } = await props.params;
    const scheduleContext = await requireScheduleAccess(eventSlug);

    if (!await readSetting('schedule-enable-open-shifts'))
        notFound();

    const days = await getOpenShiftsData(scheduleContext);

    return (
        <Page
            header={
                <Header
                    description="Pick up an extra shift — sorted by start time."
                    title="Open shifts" />
            }>
            { !days.length &&
                <Stack spacing={2} sx={{ alignItems: 'flex-start' }} useFlexGap>
                    <EmptyStateCard
                        description="All available shifts have been claimed — check back later."
                        title="No open shifts right now" />
                    <Button
                        component={Link}
                        color="secondary"
                        href={getSchedulePath(eventSlug, '/schedule')}
                        variant="contained"
                        sx={{ borderRadius: `${kPillBorderRadius}px`, textTransform: 'none' }}>
                        Back to my schedule
                    </Button>
                </Stack> }
            { days.length > 0 &&
                <Stack spacing={2} useFlexGap>
                    { days.map(day => (
                        <ScheduleSection
                            key={day.dateKey}
                            title={day.label}
                            variant="segmented">
                            { day.entries.map(entry => {
                                const timeAndLocation = entry.location
                                    ? `${entry.time} · ${entry.location}`
                                    : entry.time;

                                if (entry.clash) {
                                    return (
                                        <ScheduleListRow
                                            key={entry.id}
                                            leading={ <TeamDot color={entry.teamColour} muted /> }
                                            state="past"
                                            title={entry.title}
                                            subtitle={
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'block',
                                                        whiteSpace: 'normal',
                                                    }}>
                                                    <Box component="span" sx={{ display: 'block' }}>
                                                        {timeAndLocation}
                                                    </Box>
                                                    <Box
                                                        component="span"
                                                        sx={{
                                                            alignItems: 'center',
                                                            color: 'warning.main',
                                                            display: 'inline-flex',
                                                            gap: 0.5,
                                                            mt: 0.25,
                                                        }}>
                                                        <EventBusyOutlinedIcon
                                                            sx={{ fontSize: 14 }} />
                                                        <span>
                                                            Clashes with {entry.clash.title} (
                                                            {entry.clash.time})
                                                        </span>
                                                    </Box>
                                                </Box>
                                            } />
                                    );
                                }

                                return (
                                    <ScheduleListRow
                                        key={entry.id}
                                        leading={ <TeamDot color={entry.teamColour} /> }
                                        subtitle={timeAndLocation}
                                        title={entry.title}
                                        trailing={
                                            <ClaimShiftButton
                                                eventSlug={eventSlug}
                                                fullTime={entry.fullTime}
                                                location={entry.location}
                                                scheduleId={entry.id}
                                                teamName={entry.teamName}
                                                title={entry.title} />
                                        } />
                                );
                            }) }
                        </ScheduleSection>
                    )) }
                </Stack> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Open shifts', { event: 'event' });
