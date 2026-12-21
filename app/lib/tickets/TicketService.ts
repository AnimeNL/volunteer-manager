// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { EventTicketCategory, EventTicketProvider } from '@lib/database';
import type { FinancialFilter, FinancialFilterOptions, OrderScanAction, ProviderProduct,
    ProviderProductSales, Purchase, PurchaseDetails, Ticket, TicketConfiguration,
    TicketFinancialSummary, TicketSearchRequest, TicketSearchResults, TicketStatistics, TicketType,
    VolunteerTicket } from './Types';

/**
 * Capabilities exposed by a `TicketService` implementation, used to gate UI controls and server
 * actions according to what the underlying ticketing provider and event configuration support.
 */
export interface TicketServiceCapabilities {
    /**
     * Whether this ticket service supports cancelling existing orders.
     */
    readonly canCancelOrder: boolean;

    /**
     * Whether this ticket service supports creating new orders/tickets.
     */
    readonly canCreateOrder: boolean;

    /**
     * Whether this ticket service supports fetching live order details from the provider.
     */
    readonly canFetchOrderDetails: boolean;

    /**
     * Whether this ticket service supports listing scan actions recorded for an order.
     */
    readonly canListScanActions: boolean;

    /**
     * Whether this ticket service supports managing volunteer and associate tickets.
     */
    readonly canManageVolunteerTickets: boolean;

    /**
     * Whether this ticket service supports re-sending order confirmation e-mails.
     */
    readonly canResendConfirmation: boolean;

    /**
     * Whether this ticket service supports scanning barcodes in and out.
     */
    readonly canScanBarcodes: boolean;

    /**
     * Whether this ticket service supports updating order and ticket details.
     */
    readonly canUpdateOrder: boolean;
}

/**
 * The `TicketService` is the interface that must be implemented for each ticket service that the
 * Volunteer Manager integrates with. This abstraction layer exists in case we switch providers.
 */
export interface TicketService {
    /**
     * ID of the ticket provider this backend implements.
     */
    get id(): EventTicketProvider;

    /**
     * ID of the event for which the service has been created.
     */
    get eventId(): number | string;

    /**
     * Structured capabilities supported by this ticket service instance.
     */
    get capabilities(): TicketServiceCapabilities;

    /**
     * Provider-specific ticket type ID used when issuing volunteer tickets, when configured.
     */
    get volunteerTicketTypeId(): string | undefined;

    /**
     * Anonymizes personally identifiable information stored for non-complimentary visitor tickets
     * for this event. Returns the number of database rows affected.
     */
    anonymizeTickets(): Promise<number>;

    /**
     * Creates a link to the ticketing partner's overview page for the given `purchaseId`.
     */
    createPurchaseLink(purchaseId: number | string): string | undefined;

    /**
     * Fetches the purchase identified by the given `purchaseId`.
     */
    fetchPurchase(purchaseId: number | string): Promise<Purchase | undefined>;

    /**
     * Fetches live details for the purchase identified by `purchaseId` from the ticketing provider.
     */
    fetchPurchaseDetails(purchaseId: number | string): Promise<PurchaseDetails | undefined>;

    /**
     * Fetches the available financial filter options (such as UTM sources and campaigns) for the
     * current event.
     */
    fetchFinancialFilterOptions(): Promise<FinancialFilterOptions>;

    /**
     * Fetches categorised financial products and their daily sale counts for the given `eventId`,
     * optionally restricted by `filter`.
     */
    fetchFinancialProducts(eventId: number, filter?: FinancialFilter): Promise<ProviderProduct[]>;

    /**
     * Fetches daily sale counts for the given `productIds` in `eventId`, optionally restricted by
     * `filter`.
     */
    fetchProductSales(
        eventId: number, productIds: number[], filter?: FinancialFilter)
            : Promise<ProviderProductSales[]>;

    /**
     * Formats the given |purchaseId| in a manner that it can be presented to visitors.
     */
    formatPurchaseId(purchaseId: number | string): string;

    /**
     * Formats the given `ticketId` in a manner suitable for display in the UI.
     */
    formatTicketId(ticketId: number | string): string;

    /**
     * Returns the financial summary (most recent update timestamp and pending categorisation count)
     * for the given `eventId`.
     */
    getFinancialSummary(eventId: number): Promise<TicketFinancialSummary>;

    /**
     * Returns statistics on tickets sales in the current event.
     */
    getStatistics(): Promise<TicketStatistics | undefined>;

    /**
     * Returns whether any valid, settled sales have been recorded for the current event.
     */
    hasSales(): Promise<boolean>;

    /**
     * Lists the scan actions recorded for the purchase identified by `purchaseId` (sorted
     * newest-first by `createdAt`), or `undefined` when scan actions cannot be fetched or are
     * unsupported by this provider.
     */
    listOrderScanActions(
        purchaseId: number | string, options?: { bypassCache?: boolean })
            : Promise<OrderScanAction[] | undefined>;

    /**
     * Lists the ticket configurations that exist for the given `eventId`.
     */
    listTicketConfigurations(eventId: number): Promise<TicketConfiguration[]>;

    /**
     * Lists the ticket types that exist for the current event.
     */
    listTicketTypes(): Promise<TicketType[]>;

    /**
     * Lists the tickets that exist for the type identified by `id`.
     */
    listTicketsForType(id: number | string): Promise<Ticket[]>;

    /**
     * Lists volunteer ticket statuses for `eventId` (optionally filtered to `userIds`), keyed by
     * user ID.
     */
    listVolunteerTickets(
        eventId: number, userIds?: number[]): Promise<Map<number, VolunteerTicket>>;

    /**
     * Scans `barcode` (belonging to `purchaseId`) in or out using the configured scanner for this
     * event.
     */
    scanBarcode(
        purchaseId: number | string, barcode: string, direction: 'in' | 'out'): Promise<boolean>;

    /**
     * Searches for tickets matching the given `request`.
     */
    searchTickets(request: TicketSearchRequest): Promise<TicketSearchResults>;

    /**
     * Sends a purchase confirmation for the given `purchaseId` to the associated e-mail address.
     */
    sendPurchaseConfirmation(purchaseId: number | string): Promise<boolean>;

    /**
     * Updates the e-mail address associated with the purchase identified by `purchaseId`.
     */
    updatePurchaseEmail(purchaseId: number | string, email: string): Promise<boolean>;

    /**
     * Creates or updates the configuration for `ticketTypeId` in `eventId`. Returns whether any
     * database row was affected.
     */
    upsertTicketConfiguration(
        eventId: number,
        ticketTypeId: number | string,
        config: { activityId: number | null; category: EventTicketCategory | null }): Promise<boolean>;
}
