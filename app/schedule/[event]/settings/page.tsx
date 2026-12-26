// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

import type { CachedEvent } from '@lib/cache';
import type { SimulatedClockPreset } from './TimeOffsetForm';
import { DryRunParticipationForm } from './DryRunParticipationForm';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { ScheduleListRow } from '../components/ScheduleList';
import { ScheduleSection } from '../components/ScheduleSection';
import { TimeOffsetForm } from './TimeOffsetForm';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getBuildHash } from '@lib/BuildHash';
import { isDryRunParticipant } from '@lib/DryRun';
import { requireScheduleAccess } from '../lib/access';

const kInputDateTimeFormat = 'YYYY-MM-DD[T]HH:mm';

function formatClockDelta(offsetMs: number): string | undefined {
    const totalMinutes = Math.round(Math.abs(offsetMs) / 60_000);
    if (totalMinutes < 1)
        return undefined;

    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    const parts = [
        days > 0 ? `${days}d` : '',
        hours > 0 ? `${hours}h` : '',
        minutes > 0 && days === 0 ? `${minutes}m` : '',
    ].filter(Boolean);

    return parts.length ? `${offsetMs >= 0 ? '+' : '−'}${parts.join(' ')}` : undefined;
}

function buildClockPresets(event: CachedEvent): SimulatedClockPreset[] {
    const startTime = event.startTime.withTimeZone(event.timeZone);
    const midpointMs =
        Math.round((event.startTime.epochMilliseconds + event.endTime.epochMilliseconds) / 2);
    const midEvent = Temporal.Instant.fromEpochMilliseconds(midpointMs)
        .toZonedDateTimeISO(event.timeZone);
    const postEvent = event.endTime.withTimeZone(event.timeZone).add({ hours: 1 });

    return [
        { dateTime: formatDate(startTime, kInputDateTimeFormat), label: 'Event start' },
        { dateTime: formatDate(midEvent, kInputDateTimeFormat), label: 'Mid-event' },
        { dateTime: formatDate(postEvent, kInputDateTimeFormat), label: 'Post-event' },
    ];
}

function formatBuildDate(timeZone: string): string {
    const raw = process.env.NEXT_PUBLIC_PROJECT_BUILD_DATE;
    if (!raw)
        return 'Unavailable';

    try {
        return formatDate(
            Temporal.Instant.from(raw).toZonedDateTimeISO(timeZone), 'dddd D MMM YYYY, HH:mm');
    } catch {
        return 'Unavailable';
    }
}

/**
 * Developer settings page for the schedule portal.
 */
export default async function ScheduleSettingsPage(
    props: PageProps<'/schedule/[event]/settings'>)
{
    const { event: eventSlug } = await props.params;
    const { currentTime, event, globalDryRunTime, timeOffsetSource, user } =
        await requireScheduleAccess(
            eventSlug, { ignoreAvailabilityWindow: true, permission: 'event.settings' });

    const participating = await isDryRunParticipant(user.id);
    const deltaLabel = timeOffsetSource === 'user'
        ? formatClockDelta(currentTime.epochMilliseconds - Temporal.Now.instant().epochMilliseconds)
        : undefined;
    const buildHash = getBuildHash();
    const version = process.env.NEXT_PUBLIC_PROJECT_VERSION;

    return (
        <Page
            header={
                <Header
                    description="Time travel & test switches"
                    icon={ <SettingsOutlinedIcon /> }
                    title="Developer settings" />
            }>
            <TimeOffsetForm
                deltaLabel={deltaLabel}
                eventSlug={event.slug}
                formattedCurrentTime={formatDate(currentTime, 'dddd D MMM, HH:mm')}
                formattedGlobalDryRunTime={globalDryRunTime
                    ? formatDate(globalDryRunTime, 'dddd D MMM, HH:mm')
                    : undefined}
                initialDateTime={formatDate(currentTime, kInputDateTimeFormat)}
                presets={buildClockPresets(event)}
                timeOffsetSource={timeOffsetSource}
                timeZone={event.timeZone} />

            <ScheduleSection title="Dry run & notifications">
                <DryRunParticipationForm
                    eventSlug={event.slug}
                    initialParticipating={participating} />
            </ScheduleSection>

            <ScheduleSection title="Diagnostics">
                <ScheduleListRow title="Version"
                                 trailing={version ? `v${version} (${buildHash})` : buildHash} />
                <ScheduleListRow title="Build date" trailing={formatBuildDate(event.timeZone)} />
            </ScheduleSection>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Developer settings', { event: 'event' });
