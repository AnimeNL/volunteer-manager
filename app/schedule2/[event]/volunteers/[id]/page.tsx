// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { VolunteerSchedulePage } from '../VolunteerSchedulePage';
import { createScheduleMetadataFn } from '../../lib/generateScheduleMetadata';

/**
 * Volunteer detail and schedule page for the schedule portal.
 */
export default function ScheduleVolunteerPage(
    props: PageProps<'/schedule2/[event]/volunteers/[id]'>)
{
    return <VolunteerSchedulePage params={props.params} />;
}

export const generateMetadata = createScheduleMetadataFn('Volunteers', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
