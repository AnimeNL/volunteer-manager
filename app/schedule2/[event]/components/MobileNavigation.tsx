// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { MobileNavigationBar } from './MobileNavigationBar';
import { getNavigationData } from '../lib/data/navigationData';

/**
 * Props accepted by the <MobileNavigation> component.
 */
interface MobileNavigationProps {
    /**
     * Slug of the active `[event]` segment.
     */
    eventSlug: string;
}

/**
 * Fixed M3 Expressive floating pill bottom navigation for the schedule layout, anchored across
 * view transitions.
 */
export async function MobileNavigation(props: MobileNavigationProps) {
    const data = await getNavigationData(props.eventSlug);

    return <MobileNavigationBar data={data} />;
}
