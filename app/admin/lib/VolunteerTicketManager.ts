// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache/Types';
import type { TicketService } from '@lib/tickets/TicketService';
import { CancelTicketTask } from '@lib/scheduler/tasks/CancelTicketTask';
import { LogBuilder } from '@lib/log';
import { createTicketService } from '@lib/tickets';
import db, { tUsersEvents, tUsersEventsTickets } from '@lib/database';

import { kRegistrationStatus } from '@lib/database/Types';

/**
 * Subset of `CachedEvent` required by `VolunteerTicketManager`.
 */
export type VolunteerTicketManagerEvent = Pick<CachedEvent, 'id' | 'shortName' | 'slug' | 'tickets'>;

/**
 * Encapsulates lifecycle operations for volunteer-associated tickets within a single event,
 * including association, disassociation, automatic revocation, issuance, and metadata overrides.
 */
export class VolunteerTicketManager {
    #event: VolunteerTicketManagerEvent;
    #servicePromise?: Promise<TicketService | undefined>;

    constructor(event: VolunteerTicketManagerEvent) {
        this.#event = event;
    }

    /**
     * Returns the configured `TicketService` for the event, caching the lookup per instance.
     */
    protected async getService(): Promise<TicketService | undefined> {
        this.#servicePromise ??= createTicketService(this.#event.id);
        return this.#servicePromise;
    }

    /**
     * Returns whether `userId` currently has an active (non-cancelled) ticket for this event.
     */
    async hasActiveTicket(userId: number): Promise<boolean> {
        const service = await this.getService();
        if (!service)
            return false;

        const ticketInfo = (await service.listVolunteerTickets(this.#event.id, [ userId ]))
            .get(userId);

        return !!ticketInfo && !ticketInfo.cancelled;
    }

    /**
     * Associates `purchaseId` with `userId` for this event. Returns whether a new association row
     * was inserted (false if the volunteer or purchase is already associated).
     */
    async associate(
        userId: number, purchaseId: number | string, initiatorUserId?: number): Promise<boolean>
    {
        const service = await this.getService();
        if (!service)
            return false;

        const affectedRows = await db.insertInto(tUsersEventsTickets)
            .set({
                userId,
                eventId: this.#event.id,
                ticketProvider: service.id,
                ticketProviderPurchaseId: purchaseId.toString(),
            })
            .onConflictDoNothing()
            .executeInsert();

        if (!affectedRows)
            return false;

        LogBuilder.for('AssociateTicketWithVolunteer')
            .withInitiatorUser(initiatorUserId)
            .withAffectedUser(userId)
            .record({
                event: this.#event.shortName,
            });

        return true;
    }

    /**
     * Disassociates any ticket linked to `userId` for this event. Returns whether a row was
     * removed.
     */
    async disassociate(userId: number, initiatorUserId?: number): Promise<boolean> {
        const affectedRows = await db.deleteFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.userId.equals(userId))
                .and(tUsersEventsTickets.eventId.equals(this.#event.id))
            .executeDelete();

        LogBuilder.for('DisassociateTicketFromVolunteer')
            .withCondition(!!affectedRows)
            .withInitiatorUser(initiatorUserId)
            .withAffectedUser(userId)
            .record({
                event: this.#event.shortName,
            });

        return !!affectedRows;
    }

    /**
     * Disassociates all volunteers linked to `purchaseId` for the event's ticket provider and
     * returns the affected user IDs.
     */
    async disassociateByPurchase(purchaseId: number | string): Promise<number[]> {
        const service = await this.getService();
        if (!service)
            return [];

        const purchaseIdString = purchaseId.toString();
        const affectedUsers = await db.selectFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.eventId.equals(this.#event.id))
                .and(tUsersEventsTickets.ticketProvider.equals(service.id))
                .and(tUsersEventsTickets.ticketProviderPurchaseId.equals(purchaseIdString))
            .selectOneColumn(tUsersEventsTickets.userId)
            .executeSelectMany();

        if (affectedUsers.length > 0) {
            await db.deleteFrom(tUsersEventsTickets)
                .where(tUsersEventsTickets.eventId.equals(this.#event.id))
                    .and(tUsersEventsTickets.ticketProvider.equals(service.id))
                    .and(tUsersEventsTickets.ticketProviderPurchaseId.equals(purchaseIdString))
                .executeDelete();
        }

        return affectedUsers;
    }

    /**
     * Handles ticketing side effects after `userId`'s participation in an event team has been
     * cancelled: keeps the ticket (clearing `teamIdPrimary` if stale) when they remain accepted in
     * another team, or disassociates and schedules `CancelTicketTask` when auto-revoke is enabled.
     */
    async maybeAutoRevoke(userId: number, initiatorUserId?: number): Promise<void> {
        const ticketRecord = await db.selectFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.userId.equals(userId))
                .and(tUsersEventsTickets.eventId.equals(this.#event.id))
            .select({
                teamIdPrimary: tUsersEventsTickets.teamIdPrimary,
            })
            .executeSelectNoneOrOne();

        if (!ticketRecord)
            return;

        const remainingAcceptedTeamIds = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(userId))
                .and(tUsersEvents.eventId.equals(this.#event.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted))
            .selectOneColumn(tUsersEvents.teamId)
            .executeSelectMany();

        if (remainingAcceptedTeamIds.length > 0) {
            if (ticketRecord.teamIdPrimary !== undefined &&
                    !remainingAcceptedTeamIds.includes(ticketRecord.teamIdPrimary))
            {
                await db.update(tUsersEventsTickets)
                    .set({
                        teamIdPrimary: null,
                    })
                    .where(tUsersEventsTickets.userId.equals(userId))
                        .and(tUsersEventsTickets.eventId.equals(this.#event.id))
                    .executeUpdate();
            }

            return;
        }

        if (!this.#event.tickets?.enableAutoRevoke)
            return;

        const service = await this.getService();
        if (!service?.capabilities.canCancelOrder)
            return;

        const ticketInfo = (await service.listVolunteerTickets(this.#event.id, [ userId ]))
            .get(userId);

        if (!ticketInfo || ticketInfo.cancelled)
            return;

        await db.deleteFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.userId.equals(userId))
                .and(tUsersEventsTickets.eventId.equals(this.#event.id))
            .executeDelete();

        await CancelTicketTask.Schedule({
            event: this.#event.slug,
            orderId: ticketInfo.purchaseId,
            reason: 'Cancellation',
        });

        LogBuilder.for('CancelVolunteerTicket')
            .withInitiatorUser(initiatorUserId)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record({
                event: this.#event.shortName,
                purchaseId: ticketInfo.purchaseId,
            });
    }
}
