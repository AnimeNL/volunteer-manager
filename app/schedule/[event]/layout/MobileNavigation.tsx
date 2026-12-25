// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { MobileNavigationBar } from './MobileNavigationBar';
import { getNavigationData } from './navigationData';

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
    const full = await getNavigationData(props.eventSlug);
    const data = full ? {
        eventSlug: full.eventSlug,
        hasDutyBook: full.hasDutyBook,
        hasHelpRequests: full.hasHelpRequests,
        hasKnowledgeBase: full.hasKnowledgeBase,
        pendingHelpRequests: full.pendingHelpRequests,
        shiftStatus: full.shiftStatus,
        unreadDutyBook: full.unreadDutyBook,
    } : undefined;

    return <MobileNavigationBar data={data} eventSlug={props.eventSlug} />;
}
