// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { notFound } from 'next/navigation';

import Box from '@mui/material/Box';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { BackupOfferSection } from './BackupOfferSection';
import { ConfirmActionButton } from '../../components/ConfirmActionButton';
import { EmptyStateCard } from '../../components/EmptyStateCard';
import { Header } from '../../components/Header';
import { OpenShiftSelector } from './OpenShiftSelector';
import { Page } from '../../components/Page';
import { ScheduleListRow } from '../../components/ScheduleList';
import { ScheduleSection } from '../../components/ScheduleSection';
import { TeamDot } from '../../components/TeamDot';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';
import { getSchedulePath } from '../../lib/navigationTypes';
import { readSettings } from '@lib/Settings';
import { requireScheduleAccess } from '../../lib/access';

import { claimOpenShift } from './OpenShiftActions';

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

    return (
        <Page
            header={
                <Header
                    description={headerDescription}
                    icon={ <EventAvailableOutlinedIcon /> }
                    parent={{
                        href: getSchedulePath(eventSlug, '/schedule'),
                        label: 'Your schedule',
                    }}
                    title={openShiftsEnabled ? 'Open shifts' : 'Backup volunteering'} />
            }>
            { !openShiftsEnabled && !!backupOffersData &&
                <BackupOfferSection
                    data={backupOffersData}
                    eventSlug={eventSlug}
                    showHeading={false} /> }
            { !openShiftsEnabled && !backupOffersData &&
                <EmptyStateCard
                    description="Your teams don’t currently have backup shifts configured."
                    icon={ <EventAvailableOutlinedIcon fontSize="large" /> }
                    title="No backup shifts available" /> }
            { openShiftsEnabled &&
                <Stack spacing={2} useFlexGap>
                    { !days.length &&
                        <EmptyStateCard
                            description="All available shifts have been claimed. Check back later."
                            icon={ <EventAvailableOutlinedIcon fontSize="large" /> }
                            title="No open shifts right now" /> }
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
                                    <ConfirmActionButton
                                        action={claimOpenShift.bind(
                                            null, { event: eventSlug, scheduleId: entry.id })}
                                        confirmColor="primary"
                                        confirmLabel="Claim shift"
                                        icon={ <EventAvailableOutlinedIcon fontSize="small" /> }
                                        label="Claim"
                                        successToast={{
                                            key: `claim-shift-${entry.id}`,
                                            message: 'Shift added to your schedule',
                                        }}
                                        title="Claim this shift?"
                                        variant="contained">
                                        <Typography color="textSecondary" variant="body2">
                                            You’re picking up <strong>{entry.title}</strong> for{' '}
                                            {entry.teamName} ({entry.fullTime}). It’ll land on your
                                            schedule straight away. Thank you for stepping in!
                                        </Typography>
                                    </ConfirmActionButton>
                                ) : undefined;

                                return (
                                    <ScheduleListRow
                                        key={entry.id}
                                        leading={
                                            <TeamDot
                                                colour={entry.teamColour}
                                                colourDark={entry.teamColourDark}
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
                    { !!backupOffersData &&
                        <BackupOfferSection data={backupOffersData} eventSlug={eventSlug} /> }
                </Stack> }
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Open shifts', { event: 'event' });
