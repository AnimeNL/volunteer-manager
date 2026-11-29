// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import TipsAndUpdatesOutlinedIcon from '@mui/icons-material/TipsAndUpdatesOutlined';

import { PlaceholderPage } from '../components/PlaceholderPage';
import { createScheduleMetadataFn } from '../lib/generateScheduleMetadata';

/**
 * Placeholder Del a Rie Advies page for the schedule portal.
 */
export default function ScheduleAdvicePage(props: PageProps<'/schedule2/[event]/advice'>) {
    return (
        <PlaceholderPage
            description="Personalised advice from our friends at Del a Rie Advies."
            icon={ <TipsAndUpdatesOutlinedIcon /> }
            params={props.params}
            title="Del a Rie Advies" />
    );
}

export const generateMetadata = createScheduleMetadataFn('Del a Rie Advies', { event: 'event' });
export const instant = true;
export const prefetch = 'partial';
