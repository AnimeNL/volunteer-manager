// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import type { CachedEvent } from '@lib/cache/Types';
import type { CreateTicketTaskParams } from '@lib/scheduler/tasks/CreateTicketTask';
import type { TicketService } from '@lib/tickets/TicketService';
import type { UpdateTicketTaskParams } from '@lib/scheduler/tasks/UpdateTicketTask';
import type { VolunteerTicket } from '@lib/tickets/Types';
import { CancelTicketTask } from '@lib/scheduler/tasks/CancelTicketTask';
import { CreateTicketTask } from '@lib/scheduler/tasks/CreateTicketTask';
import { LogBuilder } from '@lib/log';
import { createTicketService } from '@lib/tickets';
import { executeTaskNow } from '@lib/scheduler';
import db, { tRoles, tTeams, tUsers, tUsersEvents, tUsersEventsTickets } from '@lib/database';

import { kRegistrationStatus } from '@lib/database';

/**
 * Resolved ticket holder and metadata details for a volunteer within an event.
 */
export interface ResolvedVolunteerTicketDetails {
    ticketTypeId: string;
    derivedFunction: string;
    derivedOrganisation: string;
    details: {
        firstName: string;
        lastName: string;
        email: string;
        function: string;
        organisation: string;
        nickname?: string;
        locale: string;
    };
}

/**
 * Persisted association preferences and metadata overrides for a volunteer's ticket.
 */
export interface VolunteerTicketRecord {
    teamIdPrimary?: number;
    ticketFunctionOverride?: string;
    ticketOrganisationOverride?: string;
}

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

    constructor(event: VolunteerTicketManagerEvent, service?: TicketService) {
        this.#event = event;
        if (service)
            this.#servicePromise = Promise.resolve(service);
    }

    /**
     * Queries sorted role and team names used as autocomplete suggestions for ticket `function`
     * and `organisation` fields.
     */
    static async listMetadataSuggestions(): Promise<{ roles: string[]; teams: string[] }> {
        const [ roles, teams ] = await Promise.all([
            db.selectFrom(tRoles)
                .selectOneColumn(tRoles.roleName)
                .orderBy(tRoles.roleName, 'asc')
                .executeSelectMany(),
            db.selectFrom(tTeams)
                .where(tTeams.teamDeleted.isNull())
                .selectOneColumn(tTeams.teamName)
                .groupBy(tTeams.teamName)
                .orderBy(tTeams.teamName, 'asc')
                .executeSelectMany(),
        ]);

        return { roles, teams };
    }

    /**
     * Returns the configured `TicketService` for the event, caching the lookup per instance.
     */
    protected async getService(): Promise<TicketService | undefined> {
        this.#servicePromise ??= createTicketService(this.#event.id);
        return this.#servicePromise;
    }

    /**
     * Returns the active (non-cancelled) `VolunteerTicket` for `userId` in this event, if any.
     */
    async #getActiveTicket(userId: number): Promise<VolunteerTicket | undefined> {
        const service = await this.getService();
        if (!service)
            return undefined;

        const ticketInfo = (await service.listVolunteerTickets(this.#event.id, [ userId ]))
            .get(userId);

        return ticketInfo && !ticketInfo.cancelled ? ticketInfo : undefined;
    }

    /**
     * Returns the persisted ticket association record (primary team and overrides) for `userId`
     * in this event, if any.
     */
    async getVolunteerRecord(userId: number): Promise<VolunteerTicketRecord | undefined> {
        const record = await db.selectFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
            .select({
                teamIdPrimary: tUsersEventsTickets.teamIdPrimary,
                ticketFunctionOverride: tUsersEventsTickets.ticketFunctionOverride,
                ticketOrganisationOverride: tUsersEventsTickets.ticketOrganisationOverride,
            })
            .executeSelectNoneOrOne();

        return record ?? undefined;
    }

    /**
     * Returns the set of purchase IDs currently associated with accepted volunteers for this event.
     */
    async listAssociatedPurchaseIds(): Promise<Set<string>> {
        const purchaseIds = await db.selectFrom(tUsersEventsTickets)
            .innerJoin(tUsersEvents)
                .on(tUsersEvents.userId.equals(tUsersEventsTickets.userId)
                    .and(tUsersEvents.eventId.equals(tUsersEventsTickets.eventId))
                    .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .where(tUsersEventsTickets.eventId.equals(this.#event.id))
            .selectOneColumn(tUsersEventsTickets.ticketProviderPurchaseId)
            .executeSelectMany();

        return new Set(purchaseIds);
    }

    /**
     * Lists all accepted volunteers for this event as candidates for ticket association, marking
     * volunteers who already hold an associated ticket as `disabled`.
     */
    async listAssociationCandidates()
        : Promise<{ id: number; label: string; disabled: boolean }[]>
    {
        const usersEventsTicketsJoin = tUsersEventsTickets.forUseInLeftJoin();

        return db.selectFrom(tUsersEvents)
            .innerJoin(tUsers)
                .on(tUsers.userId.equals(tUsersEvents.userId))
            .leftJoin(usersEventsTicketsJoin)
                .on(usersEventsTicketsJoin.userId.equals(tUsersEvents.userId)
                    .and(usersEventsTicketsJoin.eventId.equals(tUsersEvents.eventId)))
            .where(tUsersEvents.eventId.equals(this.#event.id)
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
            .select({
                id: tUsers.userId,
                label: tUsers.name,
                disabled: usersEventsTicketsJoin.ticketProviderPurchaseId.isNotNull(),
            })
            .groupBy(tUsersEvents.userId)
            .orderBy('label', 'asc')
            .executeSelectMany();
    }

    /**
     * Returns whether `userId` currently has an active (non-cancelled) ticket for this event.
     */
    async hasActiveTicket(userId: number): Promise<boolean> {
        return !!(await this.#getActiveTicket(userId));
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
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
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
     * Lists all volunteer user IDs currently linked to `purchaseId` for the event's ticket
     * provider.
     */
    async listUsersByPurchase(purchaseId: number | string): Promise<number[]> {
        const service = await this.getService();
        if (!service)
            return [];

        const purchaseIdString = purchaseId.toString();
        return db.selectFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.eventId.equals(this.#event.id)
                .and(tUsersEventsTickets.ticketProvider.equals(service.id))
                .and(tUsersEventsTickets.ticketProviderPurchaseId.equals(purchaseIdString)))
            .selectOneColumn(tUsersEventsTickets.userId)
            .executeSelectMany();
    }

    /**
     * Handles ticketing side effects after `userId`'s participation in an event team has been
     * cancelled: keeps the ticket (clearing `teamIdPrimary` if stale) when they remain accepted in
     * another team, or disassociates and schedules `CancelTicketTask` when auto-revoke is enabled.
     */
    async maybeAutoRevoke(userId: number, initiatorUserId?: number): Promise<void> {
        const ticketRecord = await db.selectFrom(tUsersEventsTickets)
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
            .select({
                teamIdPrimary: tUsersEventsTickets.teamIdPrimary,
            })
            .executeSelectNoneOrOne();

        if (!ticketRecord)
            return;

        const remainingAcceptedTeamIds = await db.selectFrom(tUsersEvents)
            .where(tUsersEvents.userId.equals(userId)
                .and(tUsersEvents.eventId.equals(this.#event.id))
                .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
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
                    .where(tUsersEventsTickets.userId.equals(userId)
                        .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
                    .executeUpdate();

                await this.syncTicket(userId);
            }

            return;
        }

        if (!this.#event.tickets?.enableAutoRevoke)
            return;

        const service = await this.getService();
        if (!service?.capabilities.canCancelOrder)
            return;

        const ticketInfo = await this.#getActiveTicket(userId);
        if (!ticketInfo)
            return;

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

    /**
     * Resolves the ticketing metadata required to create or update a volunteer's ticket, applying
     * any persisted function/organisation overrides on top of their primary team and role. Returns
     * `undefined` when any required information is missing or invalid.
     */
    async resolveDetails(userId: number, existingRecord?: VolunteerTicketRecord)
        : Promise<ResolvedVolunteerTicketDetails | undefined>
    {
        const service = await this.getService();
        const ticketTypeId = service?.volunteerTicketTypeId;
        if (!ticketTypeId)
            return undefined;

        const [ user, participations, ticketRecord ] = await Promise.all([
            db.selectFrom(tUsers)
                .where(tUsers.userId.equals(userId)
                    .and(tUsers.anonymized.isNull()))
                .select({
                    firstName: tUsers.firstName,
                    lastName: tUsers.lastName,
                    username: tUsers.username,
                    displayName: tUsers.displayName,
                    language: tUsers.language,
                })
                .executeSelectNoneOrOne(),
            db.selectFrom(tUsersEvents)
                .innerJoin(tRoles)
                    .on(tRoles.roleId.equals(tUsersEvents.roleId))
                .innerJoin(tTeams)
                    .on(tTeams.teamId.equals(tUsersEvents.teamId))
                .where(tUsersEvents.userId.equals(userId)
                    .and(tUsersEvents.eventId.equals(this.#event.id))
                    .and(tUsersEvents.registrationStatus.equals(kRegistrationStatus.Accepted)))
                .select({
                    teamId: tTeams.teamId,
                    teamName: tTeams.teamName,
                    teamDepartment: tTeams.teamDepartment,
                    roleName: tRoles.roleName,
                })
                .orderBy(tTeams.teamName, 'asc')
                .executeSelectMany(),
            existingRecord !== undefined
                ? Promise.resolve(existingRecord)
                : this.getVolunteerRecord(userId),
        ]);

        if (!user || !participations.length)
            return undefined;

        const firstName = user.firstName.trim();
        const lastName = user.lastName.trim();
        const emailResult = z.email().safeParse(user.username?.trim());

        if (!firstName || !lastName || !emailResult.success)
            return undefined;

        const primary =
            participations.find(entry => entry.teamId === ticketRecord?.teamIdPrimary)
                ?? participations[0];

        const derivedFunction = primary.roleName.trim();
        const derivedOrganisation = (primary.teamDepartment || primary.teamName).trim();

        const resolvedFunction = (ticketRecord?.ticketFunctionOverride || derivedFunction).trim();
        const resolvedOrganisation =
            (ticketRecord?.ticketOrganisationOverride || derivedOrganisation).trim();

        if (!resolvedFunction || !resolvedOrganisation)
            return undefined;

        return {
            ticketTypeId,
            derivedFunction,
            derivedOrganisation,
            details: {
                firstName,
                lastName,
                email: emailResult.data,
                function: resolvedFunction,
                organisation: resolvedOrganisation,
                nickname: user.displayName?.trim() || undefined,
                locale: user.language === 'Dutch' ? 'nl_NL' : 'en_GB',
            },
        };
    }

    /**
     * Immediately issues a ticket for `userId` via `CreateTicketTask.ExecuteNow`. Returns whether
     * issuance succeeded.
     */
    async issueTicket(userId: number, initiatorUserId?: number): Promise<boolean> {
        return this.#grantTicket(userId, 'immediate', initiatorUserId);
    }

    /**
     * Automatically schedules a `CreateTicketTask` for `userId` when auto-granting is enabled for
     * the event, the ticketing provider supports creating orders, the volunteer does not already
     * hold an active ticket, and all required ticket details are available.
     */
    async maybeAutoGrant(userId: number, initiatorUserId?: number): Promise<boolean> {
        if (!this.#event.tickets?.enableAutoGrant)
            return false;

        return this.#grantTicket(userId, 'scheduled', initiatorUserId);
    }

    /**
     * Shared implementation for immediate and scheduled volunteer ticket creation.
     */
    async #grantTicket(
        userId: number, mode: 'immediate' | 'scheduled', initiatorUserId?: number): Promise<boolean>
    {
        const service = await this.getService();
        if (!service?.capabilities.canCreateOrder)
            return false;

        if (await this.hasActiveTicket(userId))
            return false;

        const resolved = await this.resolveDetails(userId);
        if (!resolved)
            return false;

        const taskParams = {
            event: this.#event.slug,
            ticketTypeId: resolved.ticketTypeId,
            userId,
            details: resolved.details,
        };

        if (mode === 'immediate') {
            const created = await executeTaskNow<CreateTicketTaskParams>({
                taskName: 'CreateTicketTask',
                params: taskParams,
            });
            if (!created)
                return false;
        } else {
            await CreateTicketTask.Schedule(taskParams);
        }

        LogBuilder.for('CreateVolunteerTicket')
            .withInitiatorUser(initiatorUserId)
            .withAffectedUser(userId)
            .withSeverity('Error')
            .record({
                event: this.#event.shortName,
            });

        return true;
    }

    /**
     * Synchronises the volunteer's active ticket with the ticketing provider using their current
     * resolved account details, primary team, and any persisted overrides.
     */
    async syncTicket(userId: number): Promise<boolean> {
        const service = await this.getService();
        if (!service?.capabilities.canUpdateOrder)
            return false;

        const ticketInfo = await this.#getActiveTicket(userId);
        if (!ticketInfo)
            return false;

        const [ purchase, resolved ] = await Promise.all([
            service.fetchPurchase(ticketInfo.purchaseId),
            this.resolveDetails(userId),
        ]);

        const ticket = purchase?.tickets.at(0);
        if (!purchase || purchase.cancelled || !ticket || !resolved)
            return false;

        return executeTaskNow<UpdateTicketTaskParams>({
            taskName: 'UpdateTicketTask',
            params: {
                event: this.#event.slug,
                orderId: purchase.id,
                ticketId: ticket.id,
                details: {
                    name: `${resolved.details.firstName} ${resolved.details.lastName}`,
                    firstName: resolved.details.firstName,
                    lastName: resolved.details.lastName,
                    email: resolved.details.email,
                    function: resolved.details.function,
                    organisation: resolved.details.organisation,
                    nickname: resolved.details.nickname,
                },
            },
        });
    }

    /**
     * Persists optional function and organisation overrides for `userId`'s associated ticket and
     * immediately synchronises the effective values with the ticketing provider when supported.
     */
    async updateOverrides(
        userId: number,
        overrides: { function: string | null; organisation: string | null },
        initiatorUserId?: number): Promise<boolean>
    {
        const affectedRows = await db.update(tUsersEventsTickets)
            .set({
                ticketFunctionOverride: overrides.function,
                ticketOrganisationOverride: overrides.organisation,
            })
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
            .executeUpdate();

        if (!affectedRows)
            return false;

        const service = await this.getService();
        if (service?.capabilities.canUpdateOrder) {
            const synced = await this.syncTicket(userId);
            if (!synced)
                return false;
        }

        LogBuilder.for('UpdateVolunteerTicket')
            .withInitiatorUser(initiatorUserId)
            .withAffectedUser(userId)
            .withSeverity('Warning')
            .record({
                event: this.#event.shortName,
            });

        return true;
    }

    /**
     * Updates the preferred primary team for `userId`'s associated ticket and synchronises their
     * ticket details with the ticketing provider when supported.
     */
    async updatePrimaryTeam(userId: number, teamIdPrimary: number | null): Promise<boolean> {
        const affectedRows = await db.update(tUsersEventsTickets)
            .set({
                teamIdPrimary,
            })
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id)))
            .executeUpdate();

        if (!affectedRows)
            return false;

        const service = await this.getService();
        if (service?.capabilities.canUpdateOrder) {
            const synced = await this.syncTicket(userId);
            if (!synced)
                return false;
        }

        return true;
    }

    /**
     * Handles ticketing side effects after `userId` moves from `previousTeamId` to `newTeamId`:
     * remaps `teamIdPrimary` if it pointed to the old team, then syncs the ticket if active.
     */
    async onTeamChanged(userId: number, previousTeamId: number, newTeamId: number): Promise<void> {
        await db.update(tUsersEventsTickets)
            .set({
                teamIdPrimary: newTeamId,
            })
            .where(tUsersEventsTickets.userId.equals(userId)
                .and(tUsersEventsTickets.eventId.equals(this.#event.id))
                .and(tUsersEventsTickets.teamIdPrimary.equals(previousTeamId)))
            .executeUpdate();

        await this.syncTicket(userId);
    }
}
