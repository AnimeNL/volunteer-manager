// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import Box from '@mui/material/Box';

import { CollapsibleCard } from '../../components/CollapsibleCard';

/**
 * Props accepted by the `<OngoingEventsDrawer>` component.
 */
interface OngoingEventsDrawerProps {
    /**
     * Whether the drawer should start expanded (e.g. when no shorter main events are active).
     */
    defaultExpanded?: boolean;

    /**
     * Optional muted preview line rendered beneath the drawer title when collapsed.
     */
    subtitle?: string;

    /**
     * Primary label summarizing the number of ongoing and all-day spaces.
     */
    title: string;
}

/**
 * Collapsible M3 card tucking ongoing and all-day spaces behind an expandable summary header.
 */
export function OngoingEventsDrawer(props: React.PropsWithChildren<OngoingEventsDrawerProps>) {
    const { children, defaultExpanded = false, subtitle, title } = props;

    return (
        <CollapsibleCard
            defaultExpanded={defaultExpanded}
            subtitle={subtitle}
            surface="muted"
            title={title}>
            <Box sx={{ '& > *:not(:first-child)': { borderTop: 1, borderColor: 'divider' } }}>
                {children}
            </Box>
        </CollapsibleCard>
    );
}
