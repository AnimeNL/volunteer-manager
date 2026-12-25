// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';

import type { CachedEvent } from '@lib/cache';
import type { SimulatedClockPreset } from './TimeOffsetForm';
import { DryRunParticipationForm } from './DryRunParticipationForm';
import { Header } from '../components/Header';
import { Page } from '../components/Page';
import { ScheduleListRow } from '../components/ScheduleListRow';
import { ScheduleSection } from '../components/ScheduleSection';
import { TimeOffsetForm } from './TimeOffsetForm';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';
import { formatDate } from '@lib/Temporal';
import { getBuildHash } from '@lib/BuildHash';
import { isDryRunParticipant } from '@lib/DryRun';
import { requireScheduleAccess } from '../lib/access';

/**
 * Formats a clock offset in milliseconds into a concise relative delta (e.g. `+6d 12h`).
 */
function formatClockDelta(offsetMs: number): string | undefined {
    const totalMinutes = Math.round(Math.abs(offsetMs) / 60_000);
    if (totalMinutes < 1)
        return undefined;

    const sign = offsetMs >= 0 ? '+' : '−';
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    const parts: string[] = [];
    if (days > 0)
        parts.push(`${days}d`);
    if (hours > 0)
        parts.push(`${hours}h`);
    if (minutes > 0 && days === 0)
        parts.push(`${minutes}m`);

    return parts.length > 0 ? `${sign}${parts.join(' ')}` : undefined;
}

/**
 * Builds event-derived quick-jump presets for the simulated clock dialog.
 */
function buildClockPresets(event: CachedEvent): SimulatedClockPreset[] {
    const startTime = event.startTime.withTimeZone(event.timeZone);
    const midpointMs =
        Math.round((event.startTime.epochMilliseconds + event.endTime.epochMilliseconds) / 2);
    const midEvent = Temporal.Instant.fromEpochMilliseconds(midpointMs)
        .toZonedDateTimeISO(event.timeZone);
    const postEvent = event.endTime.withTimeZone(event.timeZone).add({ hours: 1 });

    return [
        {
            dateTime: formatDate(startTime, 'YYYY-MM-DD[T]HH:mm'),
            label: 'Event start',
        },
        {
            dateTime: formatDate(midEvent, 'YYYY-MM-DD[T]HH:mm'),
            label: 'Mid-event',
        },
        {
            dateTime: formatDate(postEvent, 'YYYY-MM-DD[T]HH:mm'),
            label: 'Post-event',
        },
    ];
}

/**
 * Formats the build timestamp injected by `next.config.ts` in the event’s time zone.
 */
function formatBuildDate(timeZone: string): string {
    const raw = process.env.NEXT_PUBLIC_PROJECT_BUILD_DATE;
    if (!raw)
        return 'Unavailable';

    try {
        const instant = Temporal.Instant.from(raw);
        return formatDate(instant.toZonedDateTimeISO(timeZone), 'ddd D MMM YYYY, HH:mm');
    } catch {
        return 'Unavailable';
    }
}

/**
 * Formats the portal version and runtime build hash.
 */
function formatPortalVersion(): string {
    const version = process.env.NEXT_PUBLIC_PROJECT_VERSION;
    const buildHash = getBuildHash();

    return version ? `v${version} (${buildHash})` : buildHash;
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
    const initialDateTime = formatDate(currentTime, 'YYYY-MM-DD[T]HH:mm');
    const formattedCurrentTime = formatDate(currentTime, 'ddd D MMM, HH:mm');
    const formattedGlobalDryRunTime = globalDryRunTime
        ? formatDate(globalDryRunTime, 'ddd D MMM, HH:mm')
        : undefined;
    const deltaLabel = timeOffsetSource === 'user'
        ? formatClockDelta(
            currentTime.epochMilliseconds - Temporal.Now.instant().epochMilliseconds)
        : undefined;
    const presets = buildClockPresets(event);

    const versionLabel = formatPortalVersion();
    const buildDateLabel = formatBuildDate(event.timeZone);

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
                formattedCurrentTime={formattedCurrentTime}
                formattedGlobalDryRunTime={formattedGlobalDryRunTime}
                initialDateTime={initialDateTime}
                presets={presets}
                timeOffsetSource={timeOffsetSource}
                timeZone={event.timeZone} />

            <ScheduleSection title="Dry run & notifications">
                <DryRunParticipationForm
                    eventSlug={event.slug}
                    initialParticipating={participating} />
            </ScheduleSection>

            <ScheduleSection title="Diagnostics">
                <ScheduleListRow title="Version" trailing={versionLabel} />
                <ScheduleListRow title="Build date" trailing={buildDateLabel} />
            </ScheduleSection>
        </Page>
    );
}

export const generateMetadata = createScheduleMetadataFn('Developer settings', { event: 'event' });
