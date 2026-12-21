// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use server';

import { forbidden, notFound } from 'next/navigation';
import { z } from 'zod/v4';

import type { AuthenticationContext } from '@lib/auth';
import type { CancelTicketTaskParams } from '@lib/scheduler/tasks/CancelTicketTask';
import type { CreateTicketTaskParams } from '@lib/scheduler/tasks/CreateTicketTask';
import type { OrderScanAction } from '@lib/tickets';
import type { UpdateTicketTaskParams } from '@lib/scheduler/tasks/UpdateTicketTask';
import { LogBuilder } from '@lib/log';
import { VolunteerTicketManager } from '@app/admin/lib/VolunteerTicketManager';
import { createTicketService } from '@lib/tickets';
import { executeServerAction, kNoDataRequired } from '@lib/serverAction';
import { executeTaskNow } from '@lib/scheduler';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEvent } from '@lib/auth';

/**
 * Serialised representation of a single order scan action safe to pass to Client Components.
 */
export interface SerialisedScanAction {
    /**
     * Action that took place (`check`, `scan`, or `unscan`).
     */
    action: OrderScanAction['action'];

    /**
     * ISO 8601 timestamp when the scan action was persisted by the ticketing provider.
     */
    createdAt: string;

    /**
     * ISO 8601 timestamp when the scan action was originally submitted on the scanner.
     */
    submittedAt: string;
}

/**
 * Filters `actions` to entries matching `ticketId` (keeping entries without a `ticketId`), sorts
 * them newest-first by `createdAt`, and serialises their timestamps to ISO strings.
 */
function serialiseScanActions(
    actions: OrderScanAction[], ticketId?: number | string): SerialisedScanAction[]
{
    const filtered = ticketId !== undefined
        ? actions.filter(entry => !entry.ticketId || `${entry.ticketId}` === `${ticketId}`)
        : actions;

    return [ ...filtered ]
        .sort((lhs, rhs) => Temporal.ZonedDateTime.compare(rhs.createdAt, lhs.createdAt))
        .map(entry => ({
            action: entry.action,
            createdAt: entry.createdAt.toString(),
            submittedAt: entry.submittedAt.toString(),
        }));
}

/**
 * Authenticates the request, verifies the ticket service supports |capability|, fetches the
 * purchase identified by |purchaseId|, and confirms the caller has access to it.
 */
async function requireMutablePurchase(
    authenticationContext: AuthenticationContext,
    eventSlug: string,
    purchaseId: number | string,
    operation: 'delete' | 'read' | 'update',
    capability: 'canCancelOrder' | 'canListScanActions' | 'canResendConfirmation' |
                'canScanBarcodes' | 'canUpdateOrder')
{
    const { access, event } = await requireAuthenticationWithEvent(
        authenticationContext, eventSlug, {
            permission: 'volunteers.tickets',
            operation,
        });

    const service = await createTicketService(event.id);
    if (!service?.capabilities[capability])
        notFound();

    const purchase = await service.fetchPurchase(purchaseId);
    if (!purchase)
        notFound();

    const containsVolunteerTicket = purchase.tickets.some(
        ticket => `${ticket.ticketId}` === event.tickets?.volunteerTicketId);

    if (!containsVolunteerTicket && !access.can('root'))
        forbidden();

    return { event, service, purchase };
}

/**
 * Data required to associate a purchase with a volunteer.
 */
const kAssociatePurchaseData = z.object({
    userId: z.number(),
});

/**
 * Server Action that allows the given `purchaseId` to be associated with a volunteer.
 */
export async function associatePurchase(
    eventSlug: string, purchaseId: string | number, formData: unknown)
{
    return executeServerAction(formData, kAssociatePurchaseData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'update',
            });

        const service = await createTicketService(event.id);
        if (!service)
            notFound();

        const ticketManager = new VolunteerTicketManager(event, service);
        const associated = await ticketManager.associate(data.userId, purchaseId, props.user.id);
        if (!associated) {
            return {
                success: false,
                error: 'Unable to associate the ticket, do they already have one?',
            };
        }

        return {
            success: true,
            redirect: `/admin/events/${event.slug}/tickets/volunteers/${data.userId}`,
        };
    });
}

/**
 * Server Action through which a purchase can be cancelled. This action is irrevocable.
 */
export async function cancelPurchase(eventSlug: string, purchaseId: number | string) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event, purchase, service } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'delete', 'canCancelOrder');

        if (!!purchase.cancelled) {
            return {
                success: false,
                error: 'This purchase has already been cancelled.',
            };
        }

        // Capture linked volunteers before `CancelTicketTask` disassociates the purchase on
        // successful cancellation, so audit logs attribute the cancellation appropriately.
        const ticketManager = new VolunteerTicketManager(event, service);
        const affectedUsers = await ticketManager.listUsersByPurchase(purchaseId);

        const result = await executeTaskNow<CancelTicketTaskParams>({
            taskName: 'CancelTicketTask',
            params: {
                event: event.slug,
                orderId: purchaseId,
                reason: 'Manual',
            },
        });

        if (!result) {
            return {
                success: false,
                error: 'Unable to cancel this purchase at this time.',
            };
        }

        // Write log entries for the affected tickets; associate them with a particular user when
        // it involves a known volunteer, otherwise assume that this is an associate ticket.
        if (!!affectedUsers.length) {
            for (const affectedUserId of affectedUsers) {
                LogBuilder.for('CancelVolunteerTicket')
                    .withInitiatorUser(props.user)
                    .withAffectedUser(affectedUserId)
                    .withSeverity('Error')
                    .record({
                        event: event.shortName,
                        purchaseId,
                    });
            }
        } else {
            LogBuilder.for('CancelAssociateTicket')
                .withInitiatorUser(props.user)
                .withSeverity('Error')
                .record({
                    event: event.shortName,
                    recipient: purchase.tickets.map(ticket => ticket.holder).join(', '),
                    purchaseId,
                });
        }

        return {
            success: true,

            close: true,
            redirect: `/admin/events/${event.slug}/tickets/associates/${purchaseId}`,
            refresh: true,
        };
    });
}

/**
 * Data that needs to be available to create a new ticket.
 */
const kCreateAssociateTicketData = z.object({
    firstName: z.string().trim().nonempty(),
    lastName: z.string().trim().nonempty(),
    email: z.email().nonempty(),
    nickname: z.string().trim().optional(),
    function: z.string().trim().nonempty(),
    organisation: z.string().trim().nonempty(),
});

/**
 * Server Action through which a ticket for an associate volunteer can be created.
 */
export async function createAssociateTicket(eventSlug: string, formData: unknown) {
    return executeServerAction(formData, kCreateAssociateTicketData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'create',
            });

        const service = await createTicketService(event.id);
        const ticketTypeId = service?.volunteerTicketTypeId;

        if (!service?.capabilities.canCreateOrder || !ticketTypeId)
            notFound();

        const result = await executeTaskNow<CreateTicketTaskParams>({
            taskName: 'CreateTicketTask',
            params: {
                event: event.slug,
                ticketTypeId,
                details: {
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    function: data.function,
                    organisation: data.organisation,
                    nickname: data.nickname || undefined,
                },
            },
        });

        if (!result)
            return { success: false, error: 'Unable to issue a ticket at this time.' };

        LogBuilder.for('CreateAssociateTicket')
            .withInitiatorUser(props.user)
            .withSeverity('Error')
            .record({
                event: event.shortName,
                recipient: `${data.firstName} ${data.lastName}`,
            });

        return {
            success: true,
            clear: true,
            message: 'The ticket has been created.',
            refresh: true,
        };
    });
}

/**
 * Server Action through which a ticket can be issued to a confirmed volunteer.
 */
export async function createVolunteerTicket(eventSlug: string, userId: number) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'create',
            });

        const service = await createTicketService(event.id);
        if (!service?.capabilities.canCreateOrder)
            notFound();

        const ticketManager = new VolunteerTicketManager(event, service);
        const created = await ticketManager.issueTicket(userId, props.user.id);
        if (!created) {
            return {
                success: false,
                error: 'Unable to issue a ticket for this volunteer at this time.',
            };
        }

        return {
            success: true,
            close: true,
            message: 'The ticket has been created.',
            refresh: true,
        };
    });
}

/**
 * Server Action through which the ticket associated with |userId| will be disassociated.
 */
export async function disassociatePurchase(eventSlug: string, userId: number) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'update',
            });

        const ticketManager = new VolunteerTicketManager(event);
        await ticketManager.disassociate(userId, props.user.id);

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Server Action through which scan actions recorded for a purchase (optionally scoped to a single
 * ticket) can be retrieved from the ticketing provider.
 */
export async function listTicketScanActions(
    eventSlug: string, purchaseId: number | string, ticketId?: number | string)
{
    return executeServerAction({ /* none */ }, kNoDataRequired, async (_data, props) => {
        const { service } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'read', 'canListScanActions');

        const actions = await service.listOrderScanActions(purchaseId, { bypassCache: true });
        if (!actions) {
            return {
                success: false,
                error: 'Unable to load scan history from the ticketing provider at this time.',
            };
        }

        return {
            success: true,
            actions: serialiseScanActions(actions, ticketId),
        };
    });
}

/**
 * Server Action that evicts cached scan actions for `purchaseId` and fetches fresh scan history
 * from the ticketing provider (bypassing both the 5-minute TTL cache and pre-event shortcut).
 */
export async function refreshTicketScanActions(eventSlug: string, purchaseId: number | string) {
    return executeServerAction({ /* none */ }, kNoDataRequired, async (_data, props) => {
        const { service } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'read', 'canListScanActions');

        invalidateCache('ticket.scans', {
            provider: service.id,
            purchaseId: String(purchaseId),
        });

        const actions = await service.listOrderScanActions(purchaseId, { bypassCache: true });
        if (!actions) {
            return {
                success: false,
                error: 'Unable to refresh scan history from the ticketing provider at this time.',
            };
        }

        return {
            success: true,
            refresh: true,
        };
    });
}

/**
 * Server Action through which the confirmation e-mail to can be redistributed.
 */
export async function resendPurchaseConfirmation(eventSlug: string, purchaseId: number | string) {
    return executeServerAction({ /* none */ }, z.object(), async (data, props) => {
        const { event, service } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'update', 'canResendConfirmation');

        const result = await service.sendPurchaseConfirmation(purchaseId);
        if (!result) {
            return {
                success: false,
                error: 'Unable to resend the confirmation e-mail at this time.',
            };
        }

        LogBuilder.for('ResendTicketConfirmation')
            .withInitiatorUser(props.user)
            .record({
                event: event.shortName,
                purchaseId,
            });

        return {
            success: true,
            message: 'They will receive an e-mail shortly.',
        };
    });
}

/**
 * Data required to manually scan a ticket barcode in or out.
 */
const kScanTicketBarcodeData = z.object({
    direction: z.enum([ 'in', 'out' ]),
});

/**
 * Server Action that scans the given ticket's barcode in or out with the ticketing provider and
 * returns the refreshed scan history.
 */
export async function scanTicketBarcode(
    eventSlug: string, purchaseId: number | string, ticketId: number | string, formData: unknown)
{
    return executeServerAction(formData, kScanTicketBarcodeData, async (data, props) => {
        const { event, service, purchase } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'update', 'canScanBarcodes');

        if (!!purchase.cancelled) {
            return {
                success: false,
                error: 'Cancelled tickets cannot be scanned.',
            };
        }

        const ticket = purchase.tickets.find(entry => `${entry.id}` === `${ticketId}`);
        if (!ticket)
            notFound();

        if (!ticket.barcode) {
            return {
                success: false,
                error: 'This ticket does not have a barcode to scan.',
            };
        }

        const scanned = await service.scanBarcode(purchaseId, ticket.barcode, data.direction);

        if (!scanned) {
            return {
                success: false,
                error: data.direction === 'in'
                    ? 'Unable to scan this ticket in at this time.'
                    : 'Unable to scan this ticket out at this time.',
            };
        }

        const ticketManager = new VolunteerTicketManager(event, service);
        const affectedUsers = await ticketManager.listUsersByPurchase(purchaseId);
        const logTargets = affectedUsers.length > 0 ? affectedUsers : [ undefined ];

        for (const affectedUserId of logTargets) {
            LogBuilder.for('ScanTicket')
                .withInitiatorUser(props.user)
                .withAffectedUser(affectedUserId)
                .record({
                    action: data.direction,
                    event: event.shortName,
                    purchaseId,
                });
        }

        const actions = await service.listOrderScanActions(purchaseId, { bypassCache: true });
        return {
            success: true,
            actions: actions ? serialiseScanActions(actions, ticketId) : undefined,
            message: data.direction === 'in'
                ? 'Ticket scanned in successfully.'
                : 'Ticket scanned out successfully.',
            refresh: true,
        };
    });
}

/**
 * Data required to update an associate ticket's details.
 */
const kUpdateAssociateTicketData = z.object({
    holder: z.string().trim().min(1),
    nickname: z.string().trim().optional(),
    function: z.string().trim().nonempty(),
    organisation: z.string().trim().nonempty(),
});

/**
 * Server Action that updates the details of an associate ticket.
 */
export async function updateAssociateTicket(
    eventSlug: string, purchaseId: number | string, ticketId: number | string, formData: unknown)
{
    return executeServerAction(formData, kUpdateAssociateTicketData, async (data, props) => {
        const { event, service, purchase } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'update', 'canUpdateOrder');

        if (!!purchase.cancelled) {
            return {
                success: false,
                error: 'Cancelled tickets cannot be updated.',
            };
        }

        const containsTicket = purchase.tickets.some(
            ticket => `${ticket.id}` === `${ticketId}`);

        if (!containsTicket)
            notFound();

        const details = await service.fetchPurchaseDetails(purchaseId);
        if (!details?.email) {
            return {
                success: false,
                error: 'Unable to determine the order e-mail address at this time.',
            };
        }

        const result = await executeTaskNow<UpdateTicketTaskParams>({
            taskName: 'UpdateTicketTask',
            params: {
                event: event.slug,
                orderId: purchaseId,
                ticketId,
                details: {
                    name: data.holder,
                    email: details.email,
                    function: data.function,
                    organisation: data.organisation,
                    nickname: data.nickname || undefined,
                },
            },
        });

        if (!result) {
            return {
                success: false,
                error: 'Unable to update the ticket details at this time.',
            };
        }

        LogBuilder.for('UpdateAssociateTicket')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                event: event.shortName,
                recipient: data.holder,
                purchaseId,
            });

        return {
            success: true,
            message: 'The ticket details have been updated.',
            refresh: true,
        };
    });
}

/**
 * Data required to update the e-mail address associated with a purchase.
 */
const kUpdatePurchaseEmailData = z.object({
    email: z.email().nonempty(),
});

/**
 * Server Action that updates the e-mail address associated with a purchase.
 */
export async function updatePurchaseEmail(
    eventSlug: string, purchaseId: number | string, formData: unknown)
{
    return executeServerAction(formData, kUpdatePurchaseEmailData, async (data, props) => {
        const { event, service, purchase } = await requireMutablePurchase(
            props.authenticationContext, eventSlug, purchaseId, 'update', 'canUpdateOrder');

        if (!!purchase.cancelled) {
            return {
                success: false,
                error: 'Cancelled orders cannot be updated.',
            };
        }

        const result = await service.updatePurchaseEmail(purchaseId, data.email);
        if (!result) {
            return {
                success: false,
                error: 'Unable to update the order e-mail address at this time.',
            };
        }

        LogBuilder.for('UpdateTicketPurchase')
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({
                event: event.shortName,
                purchaseId: String(purchaseId),
            });

        return {
            success: true,
            message: 'The order e-mail address has been updated.',
            refresh: true,
        };
    });
}

/**
 * Server Action that re-synchronises a volunteer's active ticket with the ticketing provider using
 * their current account details, primary team, and any persisted overrides.
 */
export async function syncVolunteerTicket(eventSlug: string, userId: number) {
    return executeServerAction({ /* none */ }, z.object(), async (_data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'update',
            });

        const ticketManager = new VolunteerTicketManager(event);
        const synced = await ticketManager.syncTicket(userId);
        if (!synced) {
            return {
                success: false,
                error: 'Unable to synchronise the ticket with the ticketing provider at this time.',
            };
        }

        return {
            success: true,
            close: true,
            message: 'The ticket has been synchronised.',
            refresh: true,
        };
    });
}

/**
 * Data required to update a volunteer's preferred primary team for their ticket.
 */
const kUpdateVolunteerPrimaryTeamData = z.object({
    teamIdPrimary: z.union([ z.number(), z.literal('') ]).optional()
        .transform(value => typeof value === 'number' ? value : null),
});

/**
 * Server Action that updates the preferred primary team association for a volunteer's ticket.
 */
export async function updateVolunteerPrimaryTeam(
    eventSlug: string, userId: number, formData: unknown)
{
    return executeServerAction(formData, kUpdateVolunteerPrimaryTeamData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'update',
            });

        const ticketManager = new VolunteerTicketManager(event);
        const updated = await ticketManager.updatePrimaryTeam(userId, data.teamIdPrimary);

        if (!updated) {
            return {
                success: false,
                error: 'Unable to update the preferred team; does this volunteer have a ticket?',
            };
        }

        return {
            success: true,
            message: 'The preferred team association has been updated.',
            refresh: true,
        };
    });
}

/**
 * Data required to update optional function and organisation overrides for a volunteer's ticket.
 */
const kUpdateVolunteerTicketData = z.object({
    function: z.string().trim().max(128).optional()
        .transform(value => value || null),
    organisation: z.string().trim().max(128).optional()
        .transform(value => value || null),
});

/**
 * Server Action that updates optional function and organisation overrides on a volunteer's ticket.
 */
export async function updateVolunteerTicket(
    eventSlug: string, userId: number, formData: unknown)
{
    return executeServerAction(formData, kUpdateVolunteerTicketData, async (data, props) => {
        const { event } = await requireAuthenticationWithEvent(
            props.authenticationContext, eventSlug, {
                permission: 'volunteers.tickets',
                operation: 'update',
            });

        const ticketManager = new VolunteerTicketManager(event);
        const updated = await ticketManager.updateOverrides(userId, {
            function: data.function,
            organisation: data.organisation,
        }, props.user.id);

        if (!updated) {
            return {
                success: false,
                error: 'Unable to update the ticket overrides at this time.',
            };
        }

        return {
            success: true,
            message: 'The ticket details have been updated.',
            refresh: true,
        };
    });
}
