// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import type { CachedEvent } from '@lib/cache';
import type { EventTicketProvider } from '@lib/database';
import type { TicketService } from './TicketService';
import { Weeztix } from './backends/Weeztix';
import { YourTicketProvider } from './backends/YourTicketProvider';
import { getEvent } from '@lib/cache';
import { readSetting } from '@lib/Settings';

export type { FinancialFilter, FinancialFilterOptions, OrderScanAction, ProviderProduct,
    ProviderProductSales, Purchase, Ticket, TicketConfiguration, TicketSearchSortField,
    VolunteerTicket } from './Types';
export type { TicketService } from './TicketService';

export { formatTicketPrice } from './TicketHelpers';

/**
 * Returns whether the given `event` has a configured ticket service.
 */
export function isTicketServiceConfigured(
    event: Pick<CachedEvent, 'tickets' | 'integrations'>): boolean
{
    if (!event.tickets?.provider)
        return false;

    switch (event.tickets.provider) {
        case 'Weeztix':
            return !!event.integrations?.weeztixEventId;

        case 'YourTicketProvider':
            return !!event.integrations?.yourTicketProviderEventId;
    }
}

/**
 * Creates a ticket service for the given `eventIdentifier`, which may either be a unique event ID
 * or an URL-safe event slug. An instance of the `TicketService` will be returned when successful,
 * whereas `undefined` will be returned when no ticket service is available.
 */
export async function createTicketService(eventIdentifier: number | string)
    : Promise<TicketService | undefined>
{
    const event = await getEvent(eventIdentifier);
    if (!event?.tickets?.provider)
        return undefined;

    let service: TicketService | undefined;
    switch (event.tickets.provider) {
        case 'Weeztix': {
            const weeztixCompanyId = await readSetting('integration-weeztix-company-id');
            if (!!event?.integrations?.weeztixEventId && !!weeztixCompanyId) {
                service = new Weeztix(event.integrations.weeztixEventId, {
                    companyId: weeztixCompanyId,
                    eventStartTime: event.startTime,
                    scannerGuid: event.tickets?.weeztixScannerGuid,
                    shopId: event.tickets?.weeztixShopGuid,
                    volunteerTicketGuid:
                        event.tickets?.weeztixVolunteerTicketGuid ?? event.tickets?.volunteerTicketId,
                });
            }

            break;
        }

        case 'YourTicketProvider':
            if (!!event?.integrations?.yourTicketProviderEventId) {
                service = new YourTicketProvider(
                    event.integrations.yourTicketProviderEventId,
                    event.tickets?.volunteerTicketId);
            }

            break;
    }

    return service;
}

/**
 * Creates a ticket service directly from a known `provider` and `providerEventId`.
 */
export function createTicketServiceForProvider(
    provider: EventTicketProvider, providerEventId: number | string): TicketService | undefined
{
    switch (provider) {
        case 'Weeztix':
            return new Weeztix(String(providerEventId));

        case 'YourTicketProvider':
            return new YourTicketProvider(Number(providerEventId));
    }
}
