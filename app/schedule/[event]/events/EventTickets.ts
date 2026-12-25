// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';
import { cache } from 'react';

import type { CachedEvent } from '@lib/cache';
import type { TicketConfiguration } from '@lib/tickets';
import { Cache } from '@lib/cache';
import { createTicketService, isTicketServiceConfigured } from '@lib/tickets';
import { formatTicketProductName } from '../lib/format';

/**
 * Aggregated ticket holder entry for a programme event's ticket product, merging tickets that share
 * the same holder name and order number.
 */
export interface EventTicketHolder {
    count: number;
    id: string;
    name: string;
    orderNumber: string;
}

/**
 * Resolved ticket product name and active ticket holders for a programme event.
 */
interface EventTicketHoldersResult {
    holders: EventTicketHolder[];
    productName: string;
    totalTickets: number;
}

/**
 * Ticket sales summary for a single product linked to a programme event.
 */
export interface EventTicketSalesEntry {
    id: number;
    limit?: number;
    name: string;
    price?: number;
    sold: number;
}

/**
 * Details of a volunteer's valid festival ticket for display in the schedule portal.
 */
interface VolunteerTicketDetails {
    barcode: string;
    orderNumber: string;
}

/**
 * Request-cached ticket loader for programme event ticket sales, ticket holders, and volunteer
 * festival tickets.
 */
export class EventTickets {
    static readonly #getService = cache(
        async (eventId: number) => await createTicketService(eventId));

    static readonly #loadConfigurations = cache(
        async (eventId: number): Promise<TicketConfiguration[]> => {
            const cached = await Cache.getInstance('ScheduleEventTickets')
                .getOrInsert<TicketConfiguration[]>(
                    { eventId, type: 'configurations' },
                    async () => {
                        const service = await EventTickets.#getService(eventId);
                        return service ? service.listTicketConfigurations(eventId) : [];
                    });

            return cached ?? [];
        });

    static readonly #loadHolders = cache(
        async (
            eventId: number, activityId: number, activityTitle: string, eventTicketId: number)
            : Promise<EventTicketHoldersResult | undefined> =>
        {
            const service = await EventTickets.#getService(eventId);
            if (!service)
                return undefined;

            const configurations = await EventTickets.#loadConfigurations(eventId);
            const config = configurations.find(entry =>
                entry.id === eventTicketId && entry.activityId === activityId && !!entry.name);
            if (!config?.name)
                return undefined;

            const tickets = await service.listTicketsForType(config.ticketTypeId);
            const groupedHolders = new Map<string, EventTicketHolder>();
            let totalTickets = 0;

            for (const ticket of tickets) {
                if (ticket.cancelled)
                    continue;

                totalTickets++;

                const name = ticket.holder?.trim() || 'Unknown holder';
                const orderNumber = service.formatPurchaseId(ticket.purchaseId);
                const key = `${orderNumber}\0${name}`;
                const existing = groupedHolders.get(key);
                if (existing) {
                    existing.count++;
                } else {
                    groupedHolders.set(key, {
                        count: 1,
                        id: `${ticket.id}`,
                        name,
                        orderNumber,
                    });
                }
            }

            const holders = [ ...groupedHolders.values() ].sort((lhs, rhs) =>
                lhs.name.localeCompare(rhs.name) ||
                lhs.orderNumber.localeCompare(rhs.orderNumber) ||
                lhs.id.localeCompare(rhs.id));

            return {
                holders,
                productName: formatTicketProductName(config.name, activityTitle),
                totalTickets,
            };
        });

    static readonly #loadVolunteerTicket = cache(
        async (eventId: number, userId: number): Promise<VolunteerTicketDetails | undefined> => {
            const cached = await Cache.getInstance('ScheduleEventTickets')
                .getOrInsert<VolunteerTicketDetails>(
                    { eventId, type: 'volunteer-ticket', userId },
                    async () => {
                        const service = await EventTickets.#getService(eventId);
                        if (!service)
                            return null;

                        const tickets = await service.listVolunteerTickets(eventId, [ userId ]);
                        const ticket = tickets.get(userId);
                        if (!ticket || ticket.cancelled || !ticket.barcode)
                            return null;

                        return {
                            barcode: ticket.barcode,
                            orderNumber: service.formatPurchaseId(ticket.purchaseId),
                        };
                    });

            return cached ?? undefined;
        });

    readonly #event: Pick<CachedEvent, 'id' | 'integrations' | 'tickets'>;

    constructor(event: Pick<CachedEvent, 'id' | 'integrations' | 'tickets'>) {
        this.#event = event;
    }

    /**
     * Returns the product name and active ticket holders for `eventTicketId` belonging to
     * `activityId`, or `undefined` when ticketing is not configured or the product does not
     * exist.
     */
    async getHolders(
        activityId: number,
        activityTitle: string,
        eventTicketId: number): Promise<EventTicketHoldersResult | undefined>
    {
        if (!isTicketServiceConfigured(this.#event))
            return undefined;

        return EventTickets.#loadHolders(this.#event.id, activityId, activityTitle, eventTicketId);
    }

    /**
     * Returns ticket sales entries linked to `activityId`, or an empty list when ticketing is not
     * configured or no ticket types are associated with the activity.
     */
    async getSales(activityId: number, activityTitle: string): Promise<EventTicketSalesEntry[]> {
        if (!isTicketServiceConfigured(this.#event))
            return [];

        const configurations = await EventTickets.#loadConfigurations(this.#event.id);
        return configurations
            .filter(config => config.activityId === activityId && !!config.name)
            .map(config => ({
                id: config.id,
                limit: config.amount !== undefined && config.amount > 0
                    ? config.amount
                    : undefined,
                name: formatTicketProductName(config.name!, activityTitle),
                price: config.price !== undefined && config.price > 0 ? config.price : undefined,
                sold: config.sold ?? 0,
            }))
            .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name));
    }

    /**
     * Returns the set of AnPlan activity IDs that have at least one configured ticket product
     * linked, or an empty set when ticketing is not configured.
     */
    async getTicketedActivityIds(): Promise<Set<number>> {
        if (!isTicketServiceConfigured(this.#event))
            return new Set();

        const configurations = await EventTickets.#loadConfigurations(this.#event.id);
        const activityIds = new Set<number>();
        for (const config of configurations) {
            if (config.activityId !== undefined && !!config.name)
                activityIds.add(config.activityId);
        }

        return activityIds;
    }

    /**
     * Returns the barcode and formatted order number of the valid, non-cancelled festival ticket
     * assigned to `userId`, or `undefined` when ticketing is not configured or no ticket has been
     * issued.
     */
    async getVolunteerTicket(userId: number): Promise<VolunteerTicketDetails | undefined> {
        if (!isTicketServiceConfigured(this.#event))
            return undefined;

        return EventTickets.#loadVolunteerTicket(this.#event.id, userId);
    }
}
