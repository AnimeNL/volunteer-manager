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
import { getSchedulePath } from '../../lib/navigationTypes';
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

    if (!scheduleContext.eventState ||
        !OpenShiftSelector.getEligibleTeamIds(
            scheduleContext.eventState, scheduleContext.user.id).size)
    {
        notFound();
    }

    const selector = new OpenShiftSelector(scheduleContext);
    const days = openShiftsEnabled ? selector.selectOpenShifts() : [];
    let totalCount = 0;
    let claimableCount = 0;
    for (const day of days) {
        totalCount += day.entries.length;
        for (const entry of day.entries) {
            if (!entry.isOwnOffer && !entry.clash)
                claimableCount++;
        }
    }

    const backupOffersData = backupOffersEnabled
        ? selector.selectBackupOffers({
            dailyLimit: settings['schedule-backup-offers-daily-limit'] ?? 2,
        })
        : undefined;

    let headerDescription = 'Put yourself down for a 1-hour backup slot';
    if (openShiftsEnabled) {
        if (claimableCount > 0)
            headerDescription = `${claimableCount} up for grabs`;
        else if (totalCount > 0)
            headerDescription = 'None available to claim';
        else
            headerDescription = 'All claimed for now';
    }

    const headerActions = openShiftsEnabled && backupOffersData
        ? <OfferBackupButton compactOnMobile data={backupOffersData} eventSlug={eventSlug} />
        : undefined;

    return (
        <Page
            header={
                <Header
                    actions={headerActions}
                    description={headerDescription}
                    icon={ <EventAvailableOutlinedIcon /> }
                    parent={{
                        href: getSchedulePath(eventSlug, '/schedule'),
                        label: 'Your schedule',
                    }}
                    title={openShiftsEnabled ? 'Open shifts' : 'Backup volunteering'} />
            }>
            { !openShiftsEnabled &&
                <EmptyStateCard
                    action={
                        backupOffersData
                            ? <OfferBackupButton data={backupOffersData} eventSlug={eventSlug} />
                            : undefined
                    }
                    description={
                        backupOffersData
                            ? 'Choose a 1-hour slot where your team needs extra backup cover.'
                            : 'Your teams don’t currently have backup shifts configured.'
                    }
                    icon={ <EventAvailableOutlinedIcon fontSize="large" /> }
                    title={
                        backupOffersData ? 'Offer backup cover' : 'No backup shifts available'
                    } /> }
            { openShiftsEnabled && !days.length &&
                <EmptyStateCard
                    description="All available shifts have been claimed. Check back later."
                    icon={ <EventAvailableOutlinedIcon fontSize="large" /> }
                    title="No open shifts right now" /> }
            { openShiftsEnabled && days.length > 0 &&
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
                                const isMuted = entry.isOwnOffer || !!entry.clash;
                                const subtitle = entry.clash ? (
                                    <Box
                                        component="span"
                                        sx={{ display: 'block', whiteSpace: 'normal' }}>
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
                                            <EventBusyOutlinedIcon sx={{ fontSize: 14 }} />
                                            <span>
                                                Clashes with {entry.clash.title} (
                                                {entry.clash.time})
                                            </span>
                                        </Box>
                                    </Box>
                                ) : timeAndLocation;
                                const trailing = entry.isOwnOffer ? (
                                    <Typography
                                        color="textSecondary"
                                        sx={{ flexShrink: 0, fontWeight: 500 }}
                                        variant="caption">
                                        Offered by you
                                    </Typography>
                                ) : !entry.clash ? (
                                    <ClaimShiftButton
                                        eventSlug={eventSlug}
                                        fullTime={entry.fullTime}
                                        scheduleId={entry.id}
                                        teamName={entry.teamName}
                                        title={entry.title} />
                                ) : undefined;

                                return (
                                    <ScheduleListRow
                                        key={entry.id}
                                        leading={
                                            <TeamDot
                                                color={entry.teamColour}
                                                colorDark={entry.teamColourDark}
                                                muted={isMuted} />
                                        }
                                        state={isMuted ? 'muted' : undefined}
                                        subtitle={subtitle}
                                        title={entry.title}
                                        trailing={trailing} />
                                );
                            }) }
                        </ScheduleSection>
                    )) }
                </Stack> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Open shifts', { event: 'event' });
