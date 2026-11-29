// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { VolunteerSchedulePage } from '../volunteers/VolunteerSchedulePage';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';

/**
 * Personal volunteer schedule page for the schedule portal.
 */
export default function SchedulePage(props: PageProps<'/schedule2/[event]/schedule'>) {
    return <VolunteerSchedulePage params={props.params} />;
}

export const generateMetadata = createScheduleMetadataFn('Your schedule', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
