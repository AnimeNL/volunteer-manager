// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Stack from '@mui/material/Stack';

import { DesktopNavigationList } from './DesktopNavigationList';
import { SidebarEventBanner } from './EventBanner';
import { getNavigationData } from './navigationData';

import { kDesktopMenuWidthPx } from '../Constants';

/**
 * Props accepted by the <DesktopNavigation> component.
 */
interface DesktopNavigationProps {
    /**
     * Slug of the active `[event]` segment.
     */
    eventSlug: string;
}

/**
 * Sticky desktop sidebar navigation for the schedule layout, displaying the event banner above
 * the route-aware navigation list.
 */
export async function DesktopNavigation(props: DesktopNavigationProps) {
    const data = await getNavigationData(props.eventSlug);

    return (
        <Stack spacing={1.5} sx={{
            display: { xs: 'none', md: 'flex' },
            flexShrink: 0,
            maxHeight: 'calc(100dvh - 24px)',
            overflowY: 'auto',
            position: 'sticky',
            top: 12,
            width: kDesktopMenuWidthPx,
        }}>
            <SidebarEventBanner eventSlug={props.eventSlug} />
            <DesktopNavigationList data={data} eventSlug={props.eventSlug} />
        </Stack>
    );
}
