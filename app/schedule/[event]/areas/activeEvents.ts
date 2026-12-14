// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventActivity, EventTimeslot } from '@lib/event/Types';
import type { ScheduleProgram } from '@lib/event';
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
 * Classified active or upcoming program timeslot entry for the active events overview.
 */
export interface ActiveProgramEntry {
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
 * Partitioned active and upcoming-soon program events at a point in time.
 */
export interface ActiveProgramOverview {
    main: ActiveProgramEntry[];
    ongoing: ActiveProgramEntry[];
    upcomingSoon: ActiveProgramEntry[];
}

/**
 * Visibility and deprioritisation options for `getActiveProgramOverview()`.
 */
export interface ActiveProgramOptions {
    includeHidden?: boolean;
    includeSynthetic?: boolean;
    ongoingThresholdMinutes?: number;
}

function shouldIncludeActivity(
    program: ScheduleProgram,
    activity: EventActivity,
    options: ActiveProgramOptions,
): boolean {
    if (program.isSyntheticActivity(activity.id))
        return options.includeSynthetic ?? false;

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

function formatLocationLabel(program: ScheduleProgram, locationId: number): string {
    const location = program.getLocation(locationId);
    if (!location)
        return '';

    const area = program.getArea(location.areaId);
    return area && area.name !== location.name
        ? `${location.name} · ${area.name}`
        : location.name;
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
        locationLabel: formatLocationLabel(program, slot.locationId),
        startMs: slot.startMs,
        timeslotId: slot.id,
        title: activity.title,
    };
}

/**
 * Classifies currently active and soon-to-start program timeslots at `nowMs`, deprioritising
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
 * Loads the active-events settings and classifies `program` at `nowMs`.
 */
export async function loadActiveProgramOverview(
    program: ScheduleProgram | undefined,
    nowMs: number,
): Promise<ActiveProgramOverview> {
    if (!program)
        return { main: [], ongoing: [], upcomingSoon: [] };

    const settings = await readSettings([
        'program-ongoing-event-threshold-minutes',
        'schedule-active-include-hidden',
        'schedule-active-include-synthetic',
    ]);

    return getActiveProgramOverview(program, nowMs, {
        includeHidden: settings['schedule-active-include-hidden'],
        includeSynthetic: settings['schedule-active-include-synthetic'],
        ongoingThresholdMinutes: settings['program-ongoing-event-threshold-minutes'],
    });
}
