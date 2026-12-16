// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Build-up and tear-down availability data stored in the database.
 */
export interface AvailabilityBuildUpTearDown {
    buildUpDayBefore: string;
    buildUpOpening: string;
    tearDownClosing: string;
    tearDownDayAfter: string;
}

/**
 * Parses a JSON-encoded build-up and tear-down availability string, returning `undefined` when
 * unset or invalid.
 */
export function parseAvailabilityBuildUpTearDown(
    serialised: unknown,
): AvailabilityBuildUpTearDown | undefined {
    if (typeof serialised !== 'string' || !serialised || serialised === 'undefined')
        return undefined;

    try {
        const parsed = JSON.parse(serialised);
        if (!parsed || typeof parsed !== 'object')
            return undefined;

        const { buildUpDayBefore, buildUpOpening, tearDownClosing, tearDownDayAfter } = parsed;
        if (typeof buildUpDayBefore !== 'string' || typeof buildUpOpening !== 'string' ||
            typeof tearDownClosing !== 'string' || typeof tearDownDayAfter !== 'string') {
            return undefined;
        }

        return { buildUpDayBefore, buildUpOpening, tearDownClosing, tearDownDayAfter };
    } catch (error: any) {
        console.warn(`Unable to parse the build-up and tear-down data: ${error}`);
        return undefined;
    }
}

/**
 * Defines the valid states for the availability timeline.
 */
type ValidStates = 'available' | 'avoid' | 'unavailable';

/**
 * Defines the colors for each availability state in the timeline component.
 */
export const kAvailabilityTimelineColours: { [k in ValidStates]: string } = {
    available: '#2E7D32',
    avoid: '#FFC107',
    unavailable: '#37474F',
};

/**
 * Defines the title labels for each availability state in the timeline component.
 */
export const kAvailabilityTimelineTitles: { [k in ValidStates]: string } = {
    available: 'Available',
    avoid: 'Avoid',
    unavailable: 'Unavailable',
};

/**
 * Defines the options in the availability exception configuration dialog.
 */
export const kExceptionTypeOptions = [
    { id: 'available', label: 'Available for shifts' },
    { id: 'avoid', label: 'Avoid shifts' },
    { id: 'unavailable', label: 'Unavailable for shifts' },
];

type ServiceHourValues = 12 | 16 | 20 | 24;
type ServiceTimingValues = '8-20' | '10-0' | '14-3';

/**
 * Options for the number of hours that a volunteer wants to work.
 */
export const kServiceHoursOptions: { id: ServiceHourValues, label: string }[] = [
    { id: 12, label: 'Up to 12 hours' },
    { id: 16, label: '12–16 hours' },
    { id: 20, label: '16–20 hours' },
    { id: 24, label: 'More than 20 hours' },
];

/**
 * Options for the shift timings that a volunteer can select.
 */
export const kServiceTimingOptions: { id: ServiceTimingValues, label: string }[] = [
    { id: '8-20', label: 'Early (08:00–20:00)' },
    { id: '10-0', label: 'Regular (10:00–00:00)' },
    { id: '14-3', label: 'Late (14:00–03:00)' },
];
