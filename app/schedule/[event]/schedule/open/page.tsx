// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { ClaimShiftButton } from './ClaimShiftButton';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { Header } from '../../components/Header';
import { OfferBackupButton } from './OfferBackupButton';
import { OpenShiftSelector } from './OpenShiftSelector';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamDot } from '../../components/TeamDot';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';

/**
 * Day-grouped list of future open shifts available for the signed-in volunteer to claim.
 */
export default async function OpenShiftsPage(props: PageProps<'/schedule/[event]/schedule/open'>) {
    const { event: eventSlug } = await props.params;
    const [ scheduleContext, settings ] = await Promise.all([
        requireScheduleAccess(eventSlug),
        readSettings([
            'schedule-backup-offers-daily-limit',
            'schedule-enable-backup-offers',
            'schedule-enable-open-shifts',
        ]),
    ]);

    const openShiftsEnabled = !!settings['schedule-enable-open-shifts'];
    const backupOffersEnabled = !!settings['schedule-enable-backup-offers'];
    if (!openShiftsEnabled && !backupOffersEnabled)
        notFound();

    const selector = new OpenShiftSelector(scheduleContext);
    const days = openShiftsEnabled ? selector.selectOpenShifts() : [];
    const openCount = days.reduce((sum, day) => sum + day.entries.length, 0);
    const backupOffersData = backupOffersEnabled
        ? selector.selectBackupOffers({
            dailyLimit: settings['schedule-backup-offers-daily-limit'] ?? 2,
        })
        : undefined;

    return (
        <Page
            header={
                <Header
                    actions={
                        backupOffersData
                            ? <OfferBackupButton data={backupOffersData} eventSlug={eventSlug} />
                            : undefined
                    }
                    description={openCount > 0 ? `${openCount} up for grabs` : 'All claimed for now'}
                    icon={ <EventAvailableOutlinedIcon /> }
                    title="Open shifts" />
            }>
            { !days.length &&
                <EmptyStateCard
                    description="All available shifts have been claimed. Check back later."
                    title="No open shifts right now" /> }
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

                                if (entry.isOwnOffer) {
                                    return (
                                        <ScheduleListRow
                                            key={entry.id}
                                            leading={ <TeamDot color={entry.teamColour} muted /> }
                                            state="past"
                                            subtitle={timeAndLocation}
                                            title={entry.title}
                                            trailing={
                                                <Typography
                                                    color="textSecondary"
                                                    sx={{ flexShrink: 0, fontWeight: 500 }}
                                                    variant="caption">
                                                    Offered by you
                                                </Typography>
                                            } />
                                    );
                                }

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
