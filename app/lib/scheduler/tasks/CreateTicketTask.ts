// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import { Cache } from '@lib/cache';
import { TaskWithParams } from '../Task';
import { createTicketService } from '@lib/tickets';
import { createWeeztixClient } from '@lib/integrations/weeztix';
import { encryptWeeztixName } from '@lib/tickets/backends/WeeztixCrypto';
import { executeTaskNow, scheduleTask } from '@lib/scheduler';
import db, { tEvents, tUsersEvents, tUsersEventsTickets, tWeeztixOrders, tWeeztixTickets }
    from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

/**
 * Parameter scheme applying to the `CreateTicketTask`.
 */
const kCreateTicketTaskParamScheme = z.object({
    /**
     * Event slug used to resolve the configured ticketing provider.
     */
    event: z.string(),

    /**
     * Unique ID of the ticket type to issue.
     */
    ticketTypeId: z.union([ z.number(), z.string().nonempty() ]),

    /**
     * Optional volunteer user ID to associate the created order with.
     */
    userId: z.number().int().positive().optional(),

    /**
     * Details about the ticket holder and order receiver.
     */
    details: z.object({
        firstName: z.string().trim().nonempty(),
        lastName: z.string().trim().nonempty(),
        email: z.email(),
        function: z.string().trim().nonempty(),
        organisation: z.string().trim().nonempty(),
        nickname: z.string().trim().optional(),
        locale: z.string().trim().nonempty().optional(),
        sendEmail: z.boolean().optional(),
    }),
});

/**
 * Type definition of the parameter scheme, to be used by TypeScript.
 */
type TaskParams = z.infer<typeof kCreateTicketTaskParamScheme>;

/**
 * Parses an optional ISO-8601 timestamp returned by Weeztix into a UTC `Temporal.ZonedDateTime`,
 * falling back to `fallback` when absent.
 */
function parseWeeztixTimestamp(
    value: string | null | undefined, fallback: Temporal.ZonedDateTime): Temporal.ZonedDateTime
{
    return value ? Temporal.Instant.from(value).toZonedDateTimeISO('UTC') : fallback;
}

/**
 * Task that issues a complimentary ticket with the event's configured ticketing provider and
 * immediately persists it in the local database without advancing the import task watermark.
 */
export class CreateTicketTask extends TaskWithParams<TaskParams> {
    /**
     * Immediately creates the ticket and awaits completion, while recording full scheduler logging
     * and instrumentation. Returns whether creation succeeded.
     */
    static async ExecuteNow(request: TaskParams): Promise<boolean> {
        return executeTaskNow<TaskParams>({
            taskName: 'CreateTicketTask',
            params: request,
        });
    }

    /**
     * Schedules creation of the ticket using the task scheduler. Returns the scheduled task ID.
     */
    static async Schedule(request: TaskParams, delayMs?: number): Promise<number> {
        return scheduleTask<TaskParams>({
            taskName: 'CreateTicketTask',
            params: request,
            delayMs: delayMs ?? 0,
        });
    }

    override validate(params: unknown): TaskParams | never {
        return kCreateTicketTaskParamScheme.parse(params);
    }

    override async execute(params: TaskParams): Promise<boolean> {
        const service = await createTicketService(params.event);
        if (!service) {
            this.log.error(`No ticket service configured for event "${params.event}".`);
            return false;
        }

        switch (service.id) {
            case 'Weeztix':
                return this.createWeeztixTicket(String(service.eventId), params);

            default:
                this.log.error(`Creating tickets is not supported for provider "${service.id}".`);
                return false;
        }
    }

    /**
     * Creates a Weeztix guestlist order, fetches its generated ticket details, and persists them
     * locally with `weeztixOrderUpdatedManual = 1` so `WeeztixImportTask` does not advance its
     * synchronisation watermark.
     */
    private async createWeeztixTicket(eventGuid: string, params: TaskParams): Promise<boolean> {
        const eventInfo = await db.selectFrom(tEvents)
            .where(tEvents.eventSlug.equals(params.event))
            .select({
                eventId: tEvents.eventId,
                shopGuid: tEvents.eventWeeztixShopGuid,
                guestTicketGuid: tEvents.eventWeeztixGuestTicketGuid,
                vendorTicketGuid: tEvents.eventWeeztixVendorTicketGuid,
                volunteerTicketGuid: tEvents.eventWeeztixVolunteerTicketGuid,
            })
            .executeSelectNoneOrOne();

        if (!eventInfo?.shopGuid) {
            this.log.error(`No Weeztix shop configured for event "${params.event}".`);
            return false;
        }

        const ticketTypeGuid = String(params.ticketTypeId);
        const allowedTicketTypes = new Set(
            [
                eventInfo.guestTicketGuid,
                eventInfo.vendorTicketGuid,
                eventInfo.volunteerTicketGuid,
            ].filter((guid): guid is string => !!guid),
        );

        if (!allowedTicketTypes.has(ticketTypeGuid)) {
            this.log.error(
                `Refusing to create Weeztix ticket: type ${ticketTypeGuid} is not a configured ` +
                `volunteer, vendor, or guest ticket for event "${params.event}".`);
            return false;
        }

        if (params.userId && await this.shouldSkipVolunteerCreation(eventInfo.eventId, params))
            return true;

        const client = await createWeeztixClient();
        const { details } = params;

        const metadata = [
            { guid: client.metaFirstNameId, value: details.firstName },
            { guid: client.metaLastNameId, value: details.lastName },
            { guid: client.metaFunctionId, value: details.function },
            { guid: client.metaOrganisationId, value: details.organisation },
        ];

        if (details.nickname)
            metadata.push({ guid: client.metaNicknameId, value: details.nickname });

        this.log.info(
            `Creating Weeztix guestlist ticket for ${details.firstName} ${details.lastName} ` +
            `(type: ${ticketTypeGuid}).`);

        const created = await client.createTicket(eventGuid, {
            email: details.email,
            first_name: details.firstName,
            last_name: details.lastName,
            locale: details.locale ?? 'en_GB',
            send_email: details.sendEmail ?? true,
            allow_swap: false,
            force_is_complete: true,
            shop_id: eventInfo.shopGuid,
            tickets: [
                {
                    guid: ticketTypeGuid,
                    count: 1,
                    metadata,
                },
            ],
        });

        const now = Temporal.Now.zonedDateTimeISO('UTC');
        const fullName = `${details.firstName} ${details.lastName}`;

        let order;
        try {
            this.log.info(`Fetching created Weeztix order ${created.order_id}.`);
            order = await client.getOrder(created.order_id);
        } catch (error) {
            this.log.error(
                `Created Weeztix order ${created.order_id}, but failed to fetch order details; ` +
                `persisting stub association for later import.`, error);

            await this.persistStubOrder(
                eventInfo.eventId, eventGuid, created.order_id, fullName, now, params.userId);
            return false;
        }

        Cache.getInstance('TicketProvider').set(`weeztix/order/${order.guid}`, {
            order: {
                email: details.email,
            },
        });

        this.log.info(`Persisting Weeztix order ${order.guid} into the local database.`);

        await db.transaction(async tx => {
            const orderValues = {
                weeztixEventGuid: eventGuid,
                weeztixOrderName: encryptWeeztixName('orders', order.guid, fullName),
                weeztixOrderStatus: order.status ?? 'paid',
                weeztixOrderCreated: parseWeeztixTimestamp(order.created_at, now),
                weeztixOrderUpdated: parseWeeztixTimestamp(order.updated_at, now),
                weeztixOrderUpdatedManual: true,
            };

            await tx.insertInto(tWeeztixOrders)
                .set({
                    weeztixGuid: order.guid,
                    ...orderValues,
                })
                .onConflictDoUpdateSet(orderValues)
                .executeInsert();

            for (const ticket of order.tickets ?? []) {
                const ticketValues = {
                    weeztixOrderGuid: order.guid,
                    weeztixEventGuid: eventGuid,
                    weeztixTicketTypeGuid: ticket.ticket?.guid ?? ticketTypeGuid,
                    weeztixTicketBarcode: ticket.ticket_number ?? '',
                    weeztixTicketName: encryptWeeztixName('tickets', ticket.guid, fullName),
                    weeztixTicketMetaFunction: details.function,
                    weeztixTicketMetaNickname: details.nickname || null,
                    weeztixTicketMetaOrganisation: details.organisation,
                    weeztixTicketPrice: 0,
                    weeztixTicketCreated: parseWeeztixTimestamp(ticket.created_at, now),
                    weeztixTicketUpdated: parseWeeztixTimestamp(ticket.updated_at, now),
                };

                await tx.insertInto(tWeeztixTickets)
                    .set({
                        weeztixGuid: ticket.guid,
                        ...ticketValues,
                    })
                    .onConflictDoUpdateSet(ticketValues)
                    .executeInsert();
            }

            if (params.userId) {
                await tx.insertInto(tUsersEventsTickets)
                    .set({
                        userId: params.userId,
                        eventId: eventInfo.eventId,
                        ticketProvider: 'Weeztix',
                        ticketProviderPurchaseId: order.guid,
                    })
                    .onConflictDoUpdateSet({
                        ticketProvider: 'Weeztix',
                        ticketProviderPurchaseId: order.guid,
                    })
                    .executeInsert();
            }
        });

        return true;
    }

    /**
     * Persists a minimal order stub and volunteer association when Weeztix created an order but
     * the follow-up `getOrder()` call failed, so `WeeztixImportTask` can backfill full details and
     * retries will not mint a duplicate ticket.
     */
    private async persistStubOrder(
        eventId: number, eventGuid: string, orderGuid: string, fullName: string,
        now: Temporal.ZonedDateTime, userId?: number): Promise<void>
    {
        await db.transaction(async tx => {
            await tx.insertInto(tWeeztixOrders)
                .set({
                    weeztixGuid: orderGuid,
                    weeztixEventGuid: eventGuid,
                    weeztixOrderName: encryptWeeztixName('orders', orderGuid, fullName),
                    weeztixOrderStatus: 'paid',
                    weeztixOrderCreated: now,
                    weeztixOrderUpdated: now,
                    weeztixOrderUpdatedManual: true,
                })
                .onConflictDoNothing()
                .executeInsert();

            if (userId) {
                await tx.insertInto(tUsersEventsTickets)
                    .set({
                        userId,
                        eventId,
                        ticketProvider: 'Weeztix',
                        ticketProviderPurchaseId: orderGuid,
                    })
                    .onConflictDoUpdateSet({
                        ticketProvider: 'Weeztix',
                        ticketProviderPurchaseId: orderGuid,
                    })
                    .executeInsert();
            }
        });
    }

    /**
     * Verifies right before calling Weeztix that `params.userId` is still an accepted volunteer
     * without an active ticket, preventing duplicate issuance from races or stale retries.
     */
    private async shouldSkipVolunteerCreation(eventId: number, params: TaskParams): Promise<boolean> {
        const userId = params.userId!;

        const isAccepted = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(userId))
                .and(tUsersEvents.eventId.equals(eventId))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted))
            .selectCountAll()
            .executeSelectOne();

        if (!isAccepted) {
            this.log.warning(
                `Skipping ticket creation: user ${userId} is no longer an accepted volunteer ` +
                `for event "${params.event}".`);
            return true;
        }

        const service = await createTicketService(eventId);
        const existingTicket =
            (await service?.listVolunteerTickets(eventId, [ userId ]))?.get(userId);

        if (existingTicket && !existingTicket.cancelled) {
            this.log.info(
                `Skipping ticket creation: user ${userId} already has active order ` +
                `${existingTicket.purchaseId}.`);
            return true;
        }

        return false;
    }
}
