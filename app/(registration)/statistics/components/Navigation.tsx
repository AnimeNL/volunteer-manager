// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Link from '@app/LinkProxy';
import { useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import EventIcon from '@mui/icons-material/Event';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';

import type { FinancialFilter, FinancialFilterOptions } from '@lib/tickets/Types';
import { FinanceFilterButton } from '@app/admin/events/[event]/finance/FinanceFilterButton';
import { FinanceUpdatedChip } from '@app/admin/events/[event]/finance/FinanceUpdatedChip';

/**
 * Props accepted by the <StatisticsLayout> component.
 */
export interface NavigationProps {
    /**
     * Events, if any, for which sales information is available to the volunteer.
     */
    enableSales: {
        /**
         * Human-presentable name of the event.
         */
        name: string;

        /**
         * Unique slug identifying the event.
         */
        slug: string;

        /**
         * Most recent time at which sales information was updated for this event, as a
         * Temporal.ZonedDateTime compatible string representation.
         */
        updated?: string;

        /**
         * Available UTM filter values discovered for this event, if any.
         */
        filterOptions?: FinancialFilterOptions;
    }[];

    // TODO: enableVolunteers <events>
}

/**
 * The <Navigation> component provides the navigation bar specific to the statistics sub-app, which
 * enables the signed in volunteer to navigate between different dashboards. It is a client-side
 * proposal as we'll want it to reflect which dashboard is currently visible.
 */
export function Navigation(props: NavigationProps) {
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const [ salesAnchorEl, setSalesAnchorEl ] = useState<HTMLElement | null>(null);

    const closeSalesMenu = () => setSalesAnchorEl(null);
    const openSalesMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
        setSalesAnchorEl(event.currentTarget);
    };

    // ---------------------------------------------------------------------------------------------

    const activeSalesEvent = useMemo(() => {
        if (!pathname.startsWith('/statistics/sales/'))
            return undefined;

        const eventSlug = pathname.slice('/statistics/sales/'.length).split('/')[0];
        return props.enableSales.find(event => event.slug === eventSlug);

    }, [ pathname, props.enableSales ]);

    const updatedAt = activeSalesEvent?.updated;

    const filter: FinancialFilter = {
        utmSource: searchParams.get('utm_source') || undefined,
        utmCampaign: searchParams.get('utm_campaign') || undefined,
    };

    const filterOptions = activeSalesEvent?.filterOptions;
    const shouldDisplayFilter = !!filterOptions && (
        filterOptions.utmSources.length > 0 || filterOptions.utmCampaigns.length > 0 ||
        !!filter.utmSource || !!filter.utmCampaign);

    // ---------------------------------------------------------------------------------------------

    const dashboardColor = pathname === '/statistics' ? 'primary' : 'inherit';
    const salesColor = pathname.startsWith('/statistics/sales') ? 'primary' : 'inherit';

    return (
        <Stack direction="row" divider= { <Divider orientation="vertical" flexItem /> }
               spacing={2} sx={{ alignItems: 'center' }}>
            <Button LinkComponent={Link} href="/statistics" color={dashboardColor}>
                Dashboard
            </Button>
            { props.enableSales.length > 0 &&
                <>
                    <Button endIcon={ <ExpandMoreIcon /> } onClick={openSalesMenu}
                            color={salesColor}>
                        Sales
                    </Button>
                    <Menu open={!!salesAnchorEl} anchorEl={salesAnchorEl} onClose={closeSalesMenu}
                          slotProps={{ list: { dense: true } }} disableScrollLock>
                        { props.enableSales.map(({ name, slug }) => (
                            <MenuItem key={slug} component={Link} onClick={closeSalesMenu}
                                      href={`/statistics/sales/${slug}`}>
                                <EventIcon fontSize="small" color="inherit" sx={{ mr: 1.5 }} />
                                {name}
                            </MenuItem>
                        )) }
                    </Menu>
                </> }
            { /* TODO: Volunteers */ }
            { (!!updatedAt || shouldDisplayFilter) &&
                <Stack direction="row" spacing={{ xs: 1, sm: 2 }}
                       sx={{ alignItems: 'center', marginLeft: 'auto !important' }}>
                    { !!updatedAt && <FinanceUpdatedChip updated={updatedAt} /> }
                    { shouldDisplayFilter &&
                        <FinanceFilterButton filter={filter} options={filterOptions} /> }
                </Stack> }
        </Stack>
    );
}
