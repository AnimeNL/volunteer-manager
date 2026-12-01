// Copyright 2025 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { forbidden, notFound } from 'next/navigation';

import type { FinancialFilter } from '@lib/tickets/Types';
import { FinanceDashboard } from '@app/admin/events/[event]/finance/FinanceDashboard';
import { determineFilters } from '../../Filters';
import { getEvent } from '@lib/cache';

/**
 * Page that displays sales statistics for a particular event. This page is only available for those
 * who have permission to see financial information, and its layout and capabilities are shared with
 * the financial overview page in the administration area.
 */
export default async function StatisticsPage(props: PageProps<'/statistics/sales/[event]'>) {
    const filters = await determineFilters();
    if (!filters.access.basic || !filters.access.finances)
        forbidden();

    const params = await props.params;

    const event = await getEvent(params.event);
    if (!event || !filters.events.find(e => e.hasSales && e.id === event.id))
        notFound();

    const searchParams = await props.searchParams;
    const filter: FinancialFilter = {
        utmSource: typeof searchParams.utm_source === 'string'
            ? searchParams.utm_source || undefined
            : undefined,
        utmCampaign: typeof searchParams.utm_campaign === 'string'
            ? searchParams.utm_campaign || undefined
            : undefined,
    };

    return (
        <FinanceDashboard disableProductLinks event={event.slug} filter={filter} />
    );
}
