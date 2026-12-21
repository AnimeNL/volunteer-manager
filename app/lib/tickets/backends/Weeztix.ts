// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTicketCategory, EventTicketProvider } from '@lib/database';
import type { FinancialFilter, FinancialFilterOptions, OrderScanAction, ProviderProduct,
    ProviderProductSales, Purchase, PurchaseDetails, Ticket, TicketConfiguration,
    TicketFinancialSummary, TicketSearchRequest, TicketSearchResults, TicketSearchSortField,
    TicketStatistics, TicketType, VolunteerTicket } from '../Types';
import type { TicketService, TicketServiceCapabilities } from '../TicketService';
import { Cache, invalidateCache } from '@lib/cache';
import { computeWeeztixTicketCapacity, createWeeztixClient } from '@lib/integrations/weeztix';
import { fetchWeeztixFinancialFilterOptions, fetchWeeztixProductSales, fetchWeeztixProducts,
    hasWeeztixSales, kWeeztixSettledOrderStatuses } from './WeeztixFinancialData';
import { listTicketConfigurationsByProvider, upsertTicketConfigurationByProvider }
    from '../TicketHelpers';
import db, { tEventsTicketsConfiguration, tUsersEventsTickets, tWeeztixOrders, tWeeztixPurchases,
    tWeeztixTicketTypes, tWeeztixTickets } from '@lib/database';

import { kWeeztixTicketType } from '@lib/database';

/**
 * Plaintext label stored for anonymized Weeztix holder and order names.
 */
const kAnonymizedName = '(anonymized)';

/**
 * Number of days before an event's start time within which automatic scan-action lookups are
 * issued; further in advance, `listOrderScanActions()` short-circuits unless `bypassCache` is set.
 */
const kPreEventScanLeadDays = 7;

/**
 * Optional configuration passed to `Weeztix`.
 */
interface WeeztixOptions {
    /**
     * Company GUID assigned to our account in Weeztix.
     */
    companyId?: string;

    /**
     * Scheduled start time of the event, used to short-circuit pre-event scan-action lookups.
     */
    eventStartTime?: Temporal.ZonedDateTime;

    /**
     * GUID of the Weeztix scanner type used for barcode scanning.
     */
    scannerGuid?: string;

    /**
     * GUID of the Weeztix shop used for ticket automation.
     */
    shopId?: string;

    /**
     * GUID of the Weeztix ticket type assigned to volunteers.
     */
    volunteerTicketGuid?: string;
}

/**
 * Normalised row projected from either `weeztix_tickets` or `weeztix_purchases` joined with its
 * owning `weeztix_orders` record (and parent `weeztix_tickets` record when applicable).
 */
interface RawTicketRow {
    id: string;
    purchaseId: string;
    ticketId: string;
    barcode?: string;
    name?: string;
    nickname?: string;
    function?: string;
    organisation?: string;
    parentTicketId?: string;
    parentTicketName?: string;
    price: number;
    created: Temporal.ZonedDateTime;
    deleted?: Temporal.ZonedDateTime;
    parentTicketDeleted?: Temporal.ZonedDateTime;
    orderName?: string;
    orderStatus: string;
    orderUpdated: Temporal.ZonedDateTime;
    orderDeleted?: Temporal.ZonedDateTime;
}

/**
 * Returns the first non-empty trimmed holder name from `candidates`.
 */
function resolveHolderName(...candidates: (string | undefined)[]): string | undefined {
    for (const candidate of candidates) {
        const trimmed = candidate?.trim();
        if (trimmed)
            return trimmed;
    }

    return undefined;
}

/**
 * Converts a `RawTicketRow` obtained from the database into a `Ticket` entry.
 */
function toTicket(row: RawTicketRow): Ticket {
    const holder = resolveHolderName(row.name, row.parentTicketName, row.orderName);
    const nickname = row.nickname?.trim() || undefined;
    const func = row.function?.trim() || undefined;
    const organisation = row.organisation?.trim() || undefined;
    const paid = kWeeztixSettledOrderStatuses.includes(row.orderStatus) ? row.created : undefined;
    const cancelled =
        row.deleted ?? row.parentTicketDeleted ?? row.orderDeleted ??
        (row.orderStatus === 'cancelled' ? row.orderUpdated : undefined);

    return {
        id: row.id,
        purchaseId: row.purchaseId,
        ticketId: row.ticketId,
        barcode: row.barcode || undefined,
        holder,
        nickname,
        function: func,
        organisation,
        complimentary: row.price === 0,
        cancelled,
        paid,
    };
}

/**
 * Compares two `TicketSearchResults['results']` entries according to `field` and `direction`.
 */
function compareTicketSearchResults(
    lhs: TicketSearchResults['results'][number],
    rhs: TicketSearchResults['results'][number],
    field: TicketSearchSortField,
    direction: 'asc' | 'desc',
): number {
    let comparison = 0;

    switch (field) {
        case 'cancelled':
            comparison = (lhs.cancelled ? 1 : 0) - (rhs.cancelled ? 1 : 0);
            break;
        case 'holder':
            comparison = (lhs.holder ?? '').localeCompare(rhs.holder ?? '');
            break;
        case 'order':
            comparison = String(lhs.purchaseId).localeCompare(String(rhs.purchaseId));
            break;
        case 'purchased':
            comparison = (lhs.purchased ?? '').localeCompare(rhs.purchased ?? '');
            break;
        case 'ticket':
            comparison = (lhs.ticketName ?? '').localeCompare(rhs.ticketName ?? '');
            break;
    }

    return direction === 'asc' ? comparison : -comparison;
}

/**
 * Implementation of the `TicketService` specific to Weeztix.
 * @see https://docs.weeztix.com/api/dashboard/dashboard
 */
export class Weeztix implements TicketService {
    #companyId: string | undefined;
    #eventId: string;
    #eventStartTime: Temporal.ZonedDateTime | undefined;
    #scannerGuid: string | undefined;
    #shopId: string | undefined;
    #volunteerTicketGuid: string | undefined;

    constructor(eventId: string, options: WeeztixOptions = {}) {
        this.#eventId = eventId;
        this.#companyId = options.companyId;
        this.#eventStartTime = options.eventStartTime;
        this.#scannerGuid = options.scannerGuid;
        this.#shopId = options.shopId;
        this.#volunteerTicketGuid = options.volunteerTicketGuid;
    }

    // ---------------------------------------------------------------------------------------------
    // TicketService implementation:
    // ---------------------------------------------------------------------------------------------

    get id(): EventTicketProvider { return 'Weeztix' };
    get eventId(): number | string { return this.#eventId; }
    get volunteerTicketTypeId(): string | undefined { return this.#volunteerTicketGuid; }

    get capabilities(): TicketServiceCapabilities {
        return {
            canCancelOrder: true,
            canCreateOrder: !!this.#shopId && !!this.#volunteerTicketGuid,
            canFetchOrderDetails: true,
            canListScanActions: true,
            canManageVolunteerTickets: !!this.#volunteerTicketGuid,
            canResendConfirmation: true,
            canScanBarcodes: !!this.#scannerGuid,
            canUpdateOrder: true,
        } as const;
    }

    async anonymizeTickets(): Promise<number> {
        return db.transaction(async tx => {
            const ticketRows = await tx.update(tWeeztixTickets)
                .set({
                    weeztixTicketName: kAnonymizedName,
                    weeztixTicketMetaNickname: null,
                })
                .where(tWeeztixTickets.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixTickets.weeztixTicketPrice.greaterThan(0))
                    .and(tWeeztixTickets.weeztixTicketName.isNotNull().or(
                        tWeeztixTickets.weeztixTicketMetaNickname.isNotNull()))
                    .and(tWeeztixTickets.weeztixTicketName.isNull().or(
                        tWeeztixTickets.weeztixTicketName.notEquals(kAnonymizedName)))
                    .and(tWeeztixTickets.weeztixTicketMetaFunction.isNull())
                    .and(tWeeztixTickets.weeztixTicketMetaOrganisation.isNull()))
                .executeUpdate();

            const purchaseRows = await tx.update(tWeeztixPurchases)
                .set({
                    weeztixPurchaseName: kAnonymizedName,
                })
                .where(tWeeztixPurchases.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixPurchases.weeztixPurchasePrice.greaterThan(0))
                    .and(tWeeztixPurchases.weeztixPurchaseName.isNotNull())
                    .and(tWeeztixPurchases.weeztixPurchaseName.notEquals(kAnonymizedName)))
                .executeUpdate();

            const orderRows = await tx.update(tWeeztixOrders)
                .set({
                    weeztixOrderName: kAnonymizedName,
                })
                .where(tWeeztixOrders.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixOrders.weeztixOrderName.isNotNull())
                    .and(tWeeztixOrders.weeztixOrderName.notEquals(kAnonymizedName)))
                .executeUpdate();

            return ticketRows + purchaseRows + orderRows;
        });
    }

    createPurchaseLink(purchaseId: number | string): string | undefined {
        if (!this.#companyId)
            return undefined;

        const baseUrl = 'https://app.weeztix.com/orders';
        return `${baseUrl}/${purchaseId}?company=${this.#companyId}&classic=true`;
    }

    async fetchFinancialFilterOptions(): Promise<FinancialFilterOptions> {
        return fetchWeeztixFinancialFilterOptions(this.#eventId);
    }

    async fetchFinancialProducts(eventId: number, filter?: FinancialFilter)
        : Promise<ProviderProduct[]>
    {
        return fetchWeeztixProducts(eventId, this.#eventId, filter);
    }

    async fetchProductSales(eventId: number, productIds: number[], filter?: FinancialFilter)
        : Promise<ProviderProductSales[]>
    {
        return fetchWeeztixProductSales(eventId, this.#eventId, productIds, filter);
    }

    async fetchPurchase(purchaseId: number | string): Promise<Purchase | undefined> {
        const orderGuid = String(purchaseId);

        const order = await db.selectFrom(tWeeztixOrders)
            .where(tWeeztixOrders.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixOrders.weeztixGuid.equals(orderGuid)))
            .select({
                id: tWeeztixOrders.weeztixGuid,
                eventId: tWeeztixOrders.weeztixEventGuid,
                name: tWeeztixOrders.weeztixOrderName,
                status: tWeeztixOrders.weeztixOrderStatus,
                created: tWeeztixOrders.weeztixOrderCreated,
                updated: tWeeztixOrders.weeztixOrderUpdated,
                deleted: tWeeztixOrders.weeztixOrderDeleted,
            })
            .executeSelectNoneOrOne();

        if (!order)
            return undefined;

        const ticketTypesJoin = tWeeztixTicketTypes.forUseInLeftJoin();

        const ticketRows = await db.selectFrom(tWeeztixTickets)
            .leftJoin(ticketTypesJoin)
                .on(ticketTypesJoin.weeztixEventGuid.equals(this.#eventId)
                    .and(ticketTypesJoin.weeztixGuid.equals(
                        tWeeztixTickets.weeztixTicketTypeGuid)))
            .where(tWeeztixTickets.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixTickets.weeztixOrderGuid.equals(orderGuid)))
            .select({
                id: tWeeztixTickets.weeztixGuid,
                ticketId: tWeeztixTickets.weeztixTicketTypeGuid,
                ticketName: ticketTypesJoin.weeztixTicketName,
                barcode: tWeeztixTickets.weeztixTicketBarcode,
                name: tWeeztixTickets.weeztixTicketName,
                nickname: tWeeztixTickets.weeztixTicketMetaNickname,
                function: tWeeztixTickets.weeztixTicketMetaFunction,
                organisation: tWeeztixTickets.weeztixTicketMetaOrganisation,
            })
            .executeSelectMany();

        const parentTicketsJoin = tWeeztixTickets.forUseInLeftJoin();

        const purchaseRows = await db.selectFrom(tWeeztixPurchases)
            .innerJoin(tWeeztixTicketTypes)
                .on(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixTicketTypes.weeztixGuid.equals(
                        tWeeztixPurchases.weeztixPurchaseTypeGuid))
                    .and(tWeeztixTicketTypes.weeztixTicketType.equals(kWeeztixTicketType.Product)))
            .leftJoin(parentTicketsJoin)
                .on(parentTicketsJoin.weeztixGuid.equals(tWeeztixPurchases.weeztixTicketGuid))
            .where(tWeeztixPurchases.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixPurchases.weeztixOrderGuid.equals(orderGuid)))
            .select({
                id: tWeeztixPurchases.weeztixGuid,
                ticketId: tWeeztixPurchases.weeztixPurchaseTypeGuid,
                ticketName: tWeeztixTicketTypes.weeztixTicketName,
                barcode: parentTicketsJoin.weeztixTicketBarcode,
                name: tWeeztixPurchases.weeztixPurchaseName,
                function: parentTicketsJoin.weeztixTicketMetaFunction,
                organisation: parentTicketsJoin.weeztixTicketMetaOrganisation,
                parentTicketId: parentTicketsJoin.weeztixGuid,
                parentTicketName: parentTicketsJoin.weeztixTicketName,
            })
            .executeSelectMany();

        return {
            id: order.id,
            eventId: order.eventId,
            name: order.name?.trim() || undefined,
            cancelled: order.deleted ?? (order.status === 'cancelled' ? order.updated : undefined),
            paid: kWeeztixSettledOrderStatuses.includes(order.status) ? order.created : undefined,
            created: order.created,
            updated: order.updated,
            tickets: [
                ...ticketRows.map(row => ({
                    id: row.id,
                    ticketId: row.ticketId,
                    ticketName: row.ticketName?.trim() || undefined,
                    barcode: row.barcode || undefined,
                    holder: resolveHolderName(row.name, order.name),
                    nickname: row.nickname?.trim() || undefined,
                    function: row.function?.trim() || undefined,
                    organisation: row.organisation?.trim() || undefined,
                })),
                ...purchaseRows.map(row => ({
                    id: row.id,
                    ticketId: row.ticketId,
                    ticketName: row.ticketName.trim() || undefined,
                    barcode: row.barcode || undefined,
                    holder: resolveHolderName(row.name, row.parentTicketName, order.name),
                    function: row.function?.trim() || undefined,
                    organisation: row.organisation?.trim() || undefined,
                })),
            ],
        };
    }

    async fetchPurchaseDetails(purchaseId: number | string): Promise<PurchaseDetails | undefined> {
        const orderGuid = String(purchaseId);
        const cache = Cache.getInstance('TicketProvider');

        try {
            const cached = await cache.getOrInsert(`weeztix/order/${orderGuid}`, async () => {
                const client = await createWeeztixClient(/* optionalMetadataFields= */ true);
                const order = await client.getOrder(orderGuid);

                return {
                    order: {
                        email: order.email?.trim() || undefined,
                    },
                };
            });

            return cached?.order;
        } catch (error) {
            console.error('Unable to fetch Weeztix order details:', error);
            return undefined;
        }
    }

    formatPurchaseId(purchaseId: number | string): string {
        return String(purchaseId).split('-')[0];
    }

    formatTicketId(ticketId: number | string): string {
        return String(ticketId).split('-')[0];
    }

    async getFinancialSummary(eventId: number): Promise<TicketFinancialSummary> {
        const eventsTicketsConfigurationJoin = tEventsTicketsConfiguration.forUseInLeftJoin();

        const mostRecentUpdate = await db.selectFrom(tWeeztixOrders)
            .where(tWeeztixOrders.weeztixEventGuid.equals(this.#eventId))
            .selectOneColumn(db.max(tWeeztixOrders.weeztixOrderUpdated))
            .executeSelectNoneOrOne() ?? undefined;

        const pendingCategorisationCount = await db.selectFrom(tWeeztixTicketTypes)
            .leftJoin(eventsTicketsConfigurationJoin)
                .on(eventsTicketsConfigurationJoin.eventId.equals(eventId)
                    .and(eventsTicketsConfigurationJoin.eventTicketWeeztixGuid.equals(
                        tWeeztixTicketTypes.weeztixGuid)))
            .where(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixTicketTypes.weeztixTicketDeleted.isNull())
                .and(eventsTicketsConfigurationJoin.eventTicketCategory.isNull()))
            .selectCountAll()
            .executeSelectOne();

        return {
            mostRecentUpdate,
            pendingCategorisationCount,
        };
    }

    async getStatistics(): Promise<TicketStatistics | undefined> {
        const cutoffDate = Temporal.Now.zonedDateTimeISO('UTC').subtract({ days: 7 });

        const ticketRows = await db.selectFrom(tWeeztixTickets)
            .innerJoin(tWeeztixOrders)
                .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixTickets.weeztixOrderGuid))
            .where(tWeeztixTickets.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixTickets.weeztixTicketDeleted.isNull())
                .and(tWeeztixOrders.weeztixOrderDeleted.isNull())
                .and(tWeeztixOrders.weeztixOrderStatus.in(kWeeztixSettledOrderStatuses)))
            .select({
                complimentary: tWeeztixTickets.weeztixTicketPrice.equals(0),
                inLastWeek: tWeeztixTickets.weeztixTicketCreated.greaterOrEqual(cutoffDate),
                count: db.countAll(),
            })
            .groupByNonAggregatedColumns()
            .executeSelectMany();

        const parentTicketsJoin = tWeeztixTickets.forUseInLeftJoin();

        const purchaseRows = await db.selectFrom(tWeeztixPurchases)
            .innerJoin(tWeeztixTicketTypes)
                .on(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixTicketTypes.weeztixGuid.equals(
                        tWeeztixPurchases.weeztixPurchaseTypeGuid))
                    .and(tWeeztixTicketTypes.weeztixTicketType.equals(kWeeztixTicketType.Product)))
            .innerJoin(tWeeztixOrders)
                .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixPurchases.weeztixOrderGuid))
            .leftJoin(parentTicketsJoin)
                .on(parentTicketsJoin.weeztixGuid.equals(tWeeztixPurchases.weeztixTicketGuid))
            .where(tWeeztixPurchases.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixPurchases.weeztixPurchaseDeleted.isNull())
                .and(parentTicketsJoin.weeztixTicketDeleted.isNull())
                .and(tWeeztixOrders.weeztixOrderDeleted.isNull())
                .and(tWeeztixOrders.weeztixOrderStatus.in(kWeeztixSettledOrderStatuses)))
            .select({
                complimentary: tWeeztixPurchases.weeztixPurchasePrice.equals(0),
                inLastWeek: tWeeztixPurchases.weeztixPurchaseCreated.greaterOrEqual(cutoffDate),
                count: db.countAll(),
            })
            .groupByNonAggregatedColumns()
            .executeSelectMany();

        const statistics: TicketStatistics = {
            tickets: { purchases: 0, guestList: 0 },
            subproducts: { purchases: 0, guestList: 0 },
            lastWeek: { purchases: 0, guestList: 0 },
            total: { purchases: 0, guestList: 0 },
        };

        for (const row of ticketRows) {
            const key = row.complimentary ? 'guestList' : 'purchases';
            statistics.tickets[key] += row.count;
            statistics.total[key] += row.count;
            if (row.inLastWeek)
                statistics.lastWeek[key] += row.count;
        }

        for (const row of purchaseRows) {
            const key = row.complimentary ? 'guestList' : 'purchases';
            statistics.subproducts[key] += row.count;
            statistics.total[key] += row.count;
            if (row.inLastWeek)
                statistics.lastWeek[key] += row.count;
        }

        return statistics;
    }

    async hasSales(): Promise<boolean> {
        return hasWeeztixSales(this.#eventId);
    }

    async listOrderScanActions(purchaseId: number | string, options?: { bypassCache?: boolean })
        : Promise<OrderScanAction[] | undefined>
    {
        const orderGuid = String(purchaseId);
        const cache = Cache.getInstance('TicketScanActions');
        const cacheKey = {
            provider: 'Weeztix' as const,
            purchaseId: orderGuid,
        };

        if (!options?.bypassCache) {
            const cached = cache.get(cacheKey);
            if (cached)
                return cached;

            if (this.#eventStartTime) {
                const leadCutoff =
                    this.#eventStartTime.subtract({ days: kPreEventScanLeadDays }).toInstant();

                if (Temporal.Instant.compare(Temporal.Now.instant(), leadCutoff) < 0)
                    return [ /* none */ ];
            }
        }

        try {
            const actions = await cache.getOrInsert(cacheKey, async () => {
                const client = await createWeeztixClient(/* optionalMetadataFields= */ true);
                const entries = await client.listOrderScanActions(orderGuid);

                return entries
                    .map(entry => ({
                        action: entry.action,
                        ticketId: entry.order_ticket_id ?? undefined,
                        submittedAt:
                            Temporal.Instant.from(entry.submitted_at).toZonedDateTimeISO('UTC'),
                        createdAt:
                            Temporal.Instant.from(entry.created_at).toZonedDateTimeISO('UTC'),
                    }))
                    .sort((lhs, rhs) => Temporal.ZonedDateTime.compare(rhs.createdAt, lhs.createdAt));
            }, options?.bypassCache);

            return actions ?? undefined;
        } catch (error) {
            console.error('Unable to list Weeztix order scan actions:', error);
            return undefined;
        }
    }

    async listTicketConfigurations(eventId: number): Promise<TicketConfiguration[]> {
        return listTicketConfigurationsByProvider(eventId, 'Weeztix');
    }

    async listTicketTypes(): Promise<TicketType[]> {
        const rows = await db.selectFrom(tWeeztixTicketTypes)
            .where(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixTicketTypes.weeztixTicketDeleted.isNull()))
            .select({
                id: tWeeztixTicketTypes.weeztixGuid,
                name: tWeeztixTicketTypes.weeztixTicketName,
                price: tWeeztixTicketTypes.weeztixTicketPrice,
                available: tWeeztixTicketTypes.weeztixTicketAvailable,
                sold: tWeeztixTicketTypes.weeztixTicketSold,
                status: tWeeztixTicketTypes.weeztixTicketStatus,
            })
            .orderBy('name', 'asc')
            .executeSelectMany();

        return rows.map(row => ({
            id: row.id,
            name: row.name.trim(),
            price: row.price,
            active: row.status === 'available' || (row.status === 'auto' && row.available > 0),
            sold: row.sold,
            amount: computeWeeztixTicketCapacity(row.available, row.sold, row.status),
        }));
    }

    async listTicketsForType(id: number | string): Promise<Ticket[]> {
        const typeGuid = String(id);

        const ticketType = await db.selectFrom(tWeeztixTicketTypes)
            .where(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixTicketTypes.weeztixGuid.equals(typeGuid)))
            .selectOneColumn(tWeeztixTicketTypes.weeztixTicketType)
            .executeSelectNoneOrOne();

        if (!ticketType)
            return [];

        if (ticketType === kWeeztixTicketType.Ticket) {
            const rows = await db.selectFrom(tWeeztixTickets)
                .innerJoin(tWeeztixOrders)
                    .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixTickets.weeztixOrderGuid))
                .where(tWeeztixTickets.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixTickets.weeztixTicketTypeGuid.equals(typeGuid))
                    .and(tWeeztixOrders.weeztixOrderStatus.notIn([ 'pending', 'expired' ])))
                .select({
                    id: tWeeztixTickets.weeztixGuid,
                    purchaseId: tWeeztixTickets.weeztixOrderGuid,
                    ticketId: tWeeztixTickets.weeztixTicketTypeGuid,
                    barcode: tWeeztixTickets.weeztixTicketBarcode,
                    name: tWeeztixTickets.weeztixTicketName,
                    nickname: tWeeztixTickets.weeztixTicketMetaNickname,
                    function: tWeeztixTickets.weeztixTicketMetaFunction,
                    organisation: tWeeztixTickets.weeztixTicketMetaOrganisation,
                    price: tWeeztixTickets.weeztixTicketPrice,
                    created: tWeeztixTickets.weeztixTicketCreated,
                    deleted: tWeeztixTickets.weeztixTicketDeleted,
                    orderName: tWeeztixOrders.weeztixOrderName,
                    orderStatus: tWeeztixOrders.weeztixOrderStatus,
                    orderUpdated: tWeeztixOrders.weeztixOrderUpdated,
                    orderDeleted: tWeeztixOrders.weeztixOrderDeleted,
                })
                .executeSelectMany();

            return rows.map(toTicket);
        }

        const ticketsJoin = tWeeztixTickets.forUseInLeftJoin();

        const rows = await db.selectFrom(tWeeztixPurchases)
            .innerJoin(tWeeztixOrders)
                .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixPurchases.weeztixOrderGuid))
            .leftJoin(ticketsJoin)
                .on(ticketsJoin.weeztixGuid.equals(tWeeztixPurchases.weeztixTicketGuid))
            .where(tWeeztixPurchases.weeztixEventGuid.equals(this.#eventId)
                .and(tWeeztixPurchases.weeztixPurchaseTypeGuid.equals(typeGuid))
                .and(tWeeztixOrders.weeztixOrderStatus.notIn([ 'pending', 'expired' ])))
            .select({
                id: tWeeztixPurchases.weeztixGuid,
                purchaseId: tWeeztixPurchases.weeztixOrderGuid,
                ticketId: tWeeztixPurchases.weeztixPurchaseTypeGuid,
                barcode: ticketsJoin.weeztixTicketBarcode,
                name: tWeeztixPurchases.weeztixPurchaseName,
                function: ticketsJoin.weeztixTicketMetaFunction,
                organisation: ticketsJoin.weeztixTicketMetaOrganisation,
                parentTicketId: ticketsJoin.weeztixGuid,
                parentTicketName: ticketsJoin.weeztixTicketName,
                price: tWeeztixPurchases.weeztixPurchasePrice,
                created: tWeeztixPurchases.weeztixPurchaseCreated,
                deleted: tWeeztixPurchases.weeztixPurchaseDeleted,
                parentTicketDeleted: ticketsJoin.weeztixTicketDeleted,
                orderName: tWeeztixOrders.weeztixOrderName,
                orderStatus: tWeeztixOrders.weeztixOrderStatus,
                orderUpdated: tWeeztixOrders.weeztixOrderUpdated,
                orderDeleted: tWeeztixOrders.weeztixOrderDeleted,
            })
            .executeSelectMany();

        return rows.map(toTicket);
    }

    async listVolunteerTickets(eventId: number, userIds?: number[])
        : Promise<Map<number, VolunteerTicket>>
    {
        if (userIds && !userIds.length)
            return new Map();

        const ticketsJoin = tWeeztixTickets.forUseInLeftJoin();

        const rows = await db.selectFrom(tUsersEventsTickets)
            .innerJoin(tWeeztixOrders)
                .on(tWeeztixOrders.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixOrders.weeztixGuid.equals(
                        tUsersEventsTickets.ticketProviderPurchaseId)))
            .leftJoin(ticketsJoin)
                .on(ticketsJoin.weeztixEventGuid.equals(this.#eventId)
                    .and(ticketsJoin.weeztixOrderGuid.equals(tWeeztixOrders.weeztixGuid))
                    .and(ticketsJoin.weeztixTicketDeleted.isNull()))
            .where(tUsersEventsTickets.eventId.equals(eventId)
                .and(tUsersEventsTickets.ticketProvider.equals('Weeztix'))
                .and(tUsersEventsTickets.userId.inIfValue(userIds)))
            .select({
                userId: tUsersEventsTickets.userId,
                purchaseId: tWeeztixOrders.weeztixGuid,
                barcode: ticketsJoin.weeztixTicketBarcode,
                paid: db.dateTimeAsString(tWeeztixOrders.weeztixOrderCreated),
                orderStatus: tWeeztixOrders.weeztixOrderStatus,
                cancelled: tWeeztixOrders.weeztixOrderDeleted.isNotNull().or(
                    tWeeztixOrders.weeztixOrderStatus.equals('cancelled')),
            })
            .executeSelectMany();

        const tickets = new Map<number, VolunteerTicket>();
        for (const row of rows) {
            const existing = tickets.get(row.userId);
            if (existing?.barcode)
                continue;

            tickets.set(row.userId, {
                purchaseId: row.purchaseId,
                barcode: row.barcode || undefined,
                paid: kWeeztixSettledOrderStatuses.includes(row.orderStatus) ? row.paid : undefined,
                cancelled: row.cancelled,
            });
        }

        return tickets;
    }

    async scanBarcode(
        purchaseId: number | string, barcode: string, direction: 'in' | 'out'): Promise<boolean>
    {
        if (!this.#scannerGuid)
            return false;

        try {
            const client = await createWeeztixClient(/* optionalMetadataFields= */ true);
            const scanned = direction === 'in'
                ? await client.scanBarcodeIn(barcode, this.#scannerGuid)
                : await client.scanBarcodeOut(barcode, this.#scannerGuid);

            if (scanned) {
                invalidateCache('ticket.scans', {
                    provider: 'Weeztix',
                    purchaseId: String(purchaseId),
                });
            }

            return scanned;
        } catch (error) {
            console.error(`Unable to scan Weeztix barcode ${direction}:`, error);
            return false;
        }
    }

    async searchTickets(request: TicketSearchRequest): Promise<TicketSearchResults> {
        const ticketTypesJoin = tWeeztixTicketTypes.forUseInLeftJoin();
        const parentTicketsJoin = tWeeztixTickets.forUseInLeftJoin();

        const ticketPurchased = db.fragmentWithType('string', 'optional').sql`
            CASE WHEN ${tWeeztixOrders.weeztixOrderStatus.in(kWeeztixSettledOrderStatuses)}
                THEN ${db.dateTimeAsString(tWeeztixTickets.weeztixTicketCreated)}
                ELSE NULL
            END`;

        const purchasePurchased = db.fragmentWithType('string', 'optional').sql`
            CASE WHEN ${tWeeztixOrders.weeztixOrderStatus.in(kWeeztixSettledOrderStatuses)}
                THEN ${db.dateTimeAsString(tWeeztixPurchases.weeztixPurchaseCreated)}
                ELSE NULL
            END`;

        const [ ticketRows, purchaseRows ] = await Promise.all([
            db.selectFrom(tWeeztixTickets)
                .innerJoin(tWeeztixOrders)
                    .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixTickets.weeztixOrderGuid))
                .leftJoin(ticketTypesJoin)
                    .on(ticketTypesJoin.weeztixEventGuid.equals(this.#eventId)
                        .and(ticketTypesJoin.weeztixGuid.equals(
                            tWeeztixTickets.weeztixTicketTypeGuid)))
                .where(tWeeztixTickets.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixOrders.weeztixOrderStatus.notIn([ 'pending', 'expired' ])))
                .select({
                    id: tWeeztixTickets.weeztixGuid,
                    purchaseId: tWeeztixTickets.weeztixOrderGuid,
                    ticketId: tWeeztixTickets.weeztixTicketTypeGuid,
                    name: tWeeztixTickets.weeztixTicketName,
                    nickname: tWeeztixTickets.weeztixTicketMetaNickname,
                    orderName: tWeeztixOrders.weeztixOrderName,
                    ticketName: ticketTypesJoin.weeztixTicketName.asOptional(),
                    barcode: tWeeztixTickets.weeztixTicketBarcode,
                    purchased: ticketPurchased,
                    cancelled: tWeeztixTickets.weeztixTicketDeleted.isNotNull().or(
                        tWeeztixOrders.weeztixOrderDeleted.isNotNull()).or(
                        tWeeztixOrders.weeztixOrderStatus.equals('cancelled')),
                    complimentary: tWeeztixTickets.weeztixTicketPrice.equals(0),
                })
                .executeSelectMany(),
            db.selectFrom(tWeeztixPurchases)
                .innerJoin(tWeeztixTicketTypes)
                    .on(tWeeztixTicketTypes.weeztixEventGuid.equals(this.#eventId)
                        .and(tWeeztixTicketTypes.weeztixGuid.equals(
                            tWeeztixPurchases.weeztixPurchaseTypeGuid))
                        .and(tWeeztixTicketTypes.weeztixTicketType.equals(
                            kWeeztixTicketType.Product)))
                .innerJoin(tWeeztixOrders)
                    .on(tWeeztixOrders.weeztixGuid.equals(tWeeztixPurchases.weeztixOrderGuid))
                .leftJoin(parentTicketsJoin)
                    .on(parentTicketsJoin.weeztixGuid.equals(tWeeztixPurchases.weeztixTicketGuid))
                .where(tWeeztixPurchases.weeztixEventGuid.equals(this.#eventId)
                    .and(tWeeztixOrders.weeztixOrderStatus.notIn([ 'pending', 'expired' ])))
                .select({
                    id: tWeeztixPurchases.weeztixGuid,
                    purchaseId: tWeeztixPurchases.weeztixOrderGuid,
                    ticketId: tWeeztixPurchases.weeztixPurchaseTypeGuid,
                    name: tWeeztixPurchases.weeztixPurchaseName,
                    parentTicketId: parentTicketsJoin.weeztixGuid,
                    parentTicketName: parentTicketsJoin.weeztixTicketName,
                    nickname: parentTicketsJoin.weeztixTicketMetaNickname,
                    orderName: tWeeztixOrders.weeztixOrderName,
                    ticketName: tWeeztixTicketTypes.weeztixTicketName.asOptional(),
                    barcode: parentTicketsJoin.weeztixTicketBarcode,
                    purchased: purchasePurchased,
                    cancelled: tWeeztixPurchases.weeztixPurchaseDeleted.isNotNull().or(
                        parentTicketsJoin.weeztixTicketDeleted.isNotNull()).or(
                        tWeeztixOrders.weeztixOrderDeleted.isNotNull()).or(
                        tWeeztixOrders.weeztixOrderStatus.equals('cancelled')),
                    complimentary: tWeeztixPurchases.weeztixPurchasePrice.equals(0),
                })
                .executeSelectMany(),
        ]);

        const needle = request.query.toLowerCase();
        const matches = (value?: string) => !!value && value.toLowerCase().includes(needle);

        const filtered: TicketSearchResults['results'] = [];

        for (const row of ticketRows) {
            if (!matches(row.name) && !matches(row.nickname) && !matches(row.orderName) &&
                !matches(row.ticketName) && !matches(row.id) && !matches(row.purchaseId) &&
                !matches(row.barcode))
            {
                continue;
            }

            filtered.push({
                id: row.id,
                purchaseId: row.purchaseId,
                ticketId: row.ticketId,
                holder: resolveHolderName(row.name, row.orderName),
                ticketName: row.ticketName,
                purchased: row.purchased,
                cancelled: row.cancelled,
                complimentary: row.complimentary,
            });
        }

        for (const row of purchaseRows) {
            if (!matches(row.name) && !matches(row.parentTicketName) && !matches(row.nickname) &&
                !matches(row.orderName) && !matches(row.ticketName) && !matches(row.id) &&
                !matches(row.purchaseId) && !matches(row.barcode))
            {
                continue;
            }

            filtered.push({
                id: row.id,
                purchaseId: row.purchaseId,
                ticketId: row.ticketId,
                holder: resolveHolderName(row.name, row.parentTicketName, row.orderName),
                ticketName: row.ticketName,
                purchased: row.purchased,
                cancelled: row.cancelled,
                complimentary: row.complimentary,
            });
        }

        const sortField = request.sort?.field ?? 'purchased';
        const sortDirection = request.sort?.direction ?? 'desc';
        filtered.sort((lhs, rhs) =>
            compareTicketSearchResults(lhs, rhs, sortField, sortDirection));

        return {
            count: filtered.length,
            results: filtered.slice(request.offset, request.offset + request.limit),
        };
    }

    async sendPurchaseConfirmation(purchaseId: number | string): Promise<boolean> {
        try {
            const client = await createWeeztixClient(/* optionalMetadataFields= */ true);
            return await client.resendConfirmationEmail(String(purchaseId));
        } catch (error) {
            console.error('Unable to resend Weeztix confirmation e-mail:', error);
            return false;
        }
    }

    async updatePurchaseEmail(purchaseId: number | string, email: string): Promise<boolean> {
        const orderGuid = String(purchaseId);

        try {
            const client = await createWeeztixClient(/* optionalMetadataFields= */ true);
            const updatedOrder = await client.updateOrderReceiver(orderGuid, { email });

            Cache.getInstance('TicketProvider').set(`weeztix/order/${orderGuid}`, {
                order: {
                    email: updatedOrder.email?.trim() || email,
                },
            });

            return true;
        } catch (error) {
            console.error('Unable to update Weeztix order e-mail:', error);
            return false;
        }
    }

    async upsertTicketConfiguration(
        eventId: number,
        ticketTypeId: number | string,
        config: { activityId: number | null; category: EventTicketCategory | null }): Promise<boolean>
    {
        return upsertTicketConfigurationByProvider(eventId, 'Weeztix', ticketTypeId, config);
    }
}
