// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { cache } from 'react';

import type { EventActivity, EventTimeslot, ScheduleProgram } from '@lib/event';
import type { VolunteerAccess } from '../lib/access';
import { formatProgramLocationLabel } from '../lib/programTime';
import { readSettings } from '@lib/Settings';

/**
 * Default minimum timeslot duration (in minutes) before an active event is classified as ongoing.
 */
const kDefaultOngoingThresholdMinutes = 180;

/**
 * Number of milliseconds in one minute.
 */
const kMinutesToMs = 60 * 1000;

/**
 * Lookahead window (in milliseconds) for events starting soon.
 */
const kUpcomingWindowMs = 30 * 60 * 1000;

/**
 * Classified active or upcoming programme timeslot entry for the active events overview.
 */
interface ActiveProgramEntry {
    activityId: number;
    areaId: number;
    endMs: number;
    hidden: boolean;
    locationLabel: string;
    startMs: number;
    timeslotId: number;
    title: string;
}

/**
 * Partitioned active and upcoming-soon programme events at a point in time.
 */
interface ActiveProgramOverview {
    main: ActiveProgramEntry[];
    ongoing: ActiveProgramEntry[];
    upcomingSoon: ActiveProgramEntry[];
}

/**
 * Visibility and deprioritisation options for `getActiveProgramOverview()`.
 */
interface ActiveProgramOptions {
    canSeeActivity?: (activityId: number) => boolean;
    includeHidden?: boolean;
    includeSynthetic?: boolean;
    ongoingThresholdMinutes?: number;
}

function shouldIncludeActivity(
    program: ScheduleProgram,
    activity: EventActivity,
    options: ActiveProgramOptions,
): boolean {
    if (program.isSyntheticActivity(activity.id)) {
        return (options.includeSynthetic ?? false) &&
            (options.canSeeActivity ? options.canSeeActivity(activity.id) : true);
    }

    if (!activity.visible)
        return options.includeHidden ?? false;

    return true;
}

function isOngoingTimeslot(
    program: ScheduleProgram,
    slot: EventTimeslot,
    thresholdMs: number,
): boolean {
    if (slot.endMs - slot.startMs >= thresholdMs)
        return true;

    return program.getSingleActivityForLocation(slot.locationId) !== undefined;
}

function toEntry(
    program: ScheduleProgram,
    slot: EventTimeslot,
    options: ActiveProgramOptions,
): ActiveProgramEntry | undefined {
    const activity = program.getActivity(slot.activityId);
    if (!activity || !shouldIncludeActivity(program, activity, options))
        return undefined;

    return {
        activityId: activity.id,
        areaId: slot.areaId,
        endMs: slot.endMs,
        hidden: !activity.visible,
        locationLabel: formatProgramLocationLabel(program, slot.locationId),
        startMs: slot.startMs,
        timeslotId: slot.id,
        title: activity.title,
    };
}

/**
 * Classifies currently active and soon-to-start programme timeslots at `nowMs`, deprioritising
 * long-running and single-activity-room events into `ongoing`.
 */
export function getActiveProgramOverview(
    program: ScheduleProgram,
    nowMs: number,
    options: ActiveProgramOptions = {},
): ActiveProgramOverview {
    const thresholdMinutes = options.ongoingThresholdMinutes && options.ongoingThresholdMinutes > 0
        ? options.ongoingThresholdMinutes
        : kDefaultOngoingThresholdMinutes;
    const thresholdMs = thresholdMinutes * kMinutesToMs;

    const main: ActiveProgramEntry[] = [];
    const ongoing: ActiveProgramEntry[] = [];

    for (const slot of program.getActiveTimeslotsAt(nowMs)) {
        const entry = toEntry(program, slot, options);
        if (!entry)
            continue;

        if (isOngoingTimeslot(program, slot, thresholdMs))
            ongoing.push(entry);
        else
            main.push(entry);
    }

    const upcomingSoon: ActiveProgramEntry[] = [];
    const upcomingEndMs = nowMs + kUpcomingWindowMs;

    for (const slot of program.getOverlappingTimeslots(nowMs, upcomingEndMs + 1)) {
        if (slot.startMs <= nowMs || slot.startMs > upcomingEndMs)
            continue;
        if (isOngoingTimeslot(program, slot, thresholdMs))
            continue;

        const entry = toEntry(program, slot, options);
        if (entry)
            upcomingSoon.push(entry);
    }

    main.sort((lhs, rhs) =>
        lhs.endMs - rhs.endMs ||
        (lhs.endMs - lhs.startMs) - (rhs.endMs - rhs.startMs) ||
        lhs.title.localeCompare(rhs.title));

    upcomingSoon.sort((lhs, rhs) =>
        lhs.startMs - rhs.startMs ||
        lhs.title.localeCompare(rhs.title));

    ongoing.sort((lhs, rhs) =>
        (lhs.endMs - lhs.startMs) - (rhs.endMs - rhs.startMs) ||
        lhs.title.localeCompare(rhs.title));

    return { main, ongoing, upcomingSoon };
}

/**
 * Counts currently active (`main` and `ongoing`) events per area ID.
 */
export function countActiveEventsByArea(
    overview: Pick<ActiveProgramOverview, 'main' | 'ongoing'>,
): Map<number, number> {
    const counts = new Map<number, number>();
    for (const entry of overview.main)
        counts.set(entry.areaId, (counts.get(entry.areaId) ?? 0) + 1);
    for (const entry of overview.ongoing)
        counts.set(entry.areaId, (counts.get(entry.areaId) ?? 0) + 1);

    return counts;
}

/**
 * Loads the active-events settings and classifies `program` at `nowMs`. Cached per request so
 * layout navigation and `/areas` routes share a single computation.
 */
export const loadActiveProgramOverview = cache(
    async (
        program: ScheduleProgram | undefined,
        nowMs: number,
        volunteers?: VolunteerAccess,
    ): Promise<ActiveProgramOverview> => {
        if (!program)
            return { main: [], ongoing: [], upcomingSoon: [] };

        const settings = await readSettings([
            'program-ongoing-event-threshold-minutes',
            'schedule-active-include-hidden',
            'schedule-active-include-synthetic',
        ]);

        return getActiveProgramOverview(program, nowMs, {
            canSeeActivity: volunteers
                ? activityId => volunteers.canSeeActivity(activityId)
                : undefined,
            includeHidden: settings['schedule-active-include-hidden'],
            includeSynthetic: settings['schedule-active-include-synthetic'],
            ongoingThresholdMinutes: settings['program-ongoing-event-threshold-minutes'],
        });
    });
