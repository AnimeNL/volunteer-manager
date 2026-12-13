// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Stack from '@mui/material/Stack';

import { ScheduleSearchBar } from '../search/ScheduleSearchBar';

/**
 * Props accepted by the `<ApplicationBar>` component.
 */
interface ApplicationBarProps {
    /**
     * Account menu button rendered beside the search dock from the Server Component layout.
     */
    accountMenu: React.ReactNode;

    /**
     * Configured check-in cadence used as the client-side search index staleness window.
     */
    checkInRateSeconds: number;

    /**
     * Event slug currently viewed by the volunteer.
     */
    eventSlug: string;

    /**
     * Whether the signed-in volunteer has a ticket so "Your ticket" can be searched locally.
     */
    hasTicket: boolean;

    /**
     * Whether live search is active for the current visitor (requires authenticated event access).
     */
    searchEnabled: boolean;
}

/**
 * Outer M3 Expressive search pill dock and circular account button for the schedule portal.
 */
export function ApplicationBar(props: ApplicationBarProps) {
    const { accountMenu, checkInRateSeconds, eventSlug, hasTicket, searchEnabled } = props;

    return (
        <Stack component="header" direction="row" spacing={1.5} sx={{
            alignItems: 'center',
            flexShrink: 0,
            px: { xs: 1.5, md: 0 },
            pt: { xs: 'calc(12px + env(safe-area-inset-top, 0px))', md: 0 },
            viewTransitionName: 'schedule-header',
        }}>
            <ScheduleSearchBar
                checkInRateSeconds={checkInRateSeconds}
                eventSlug={eventSlug}
                hasTicket={hasTicket}
                searchEnabled={searchEnabled} />
            {accountMenu}
        </Stack>
    );
}
