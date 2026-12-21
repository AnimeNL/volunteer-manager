// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import type { TicketService } from '@lib/tickets';
import { TicketScannerDialog } from './TicketScannerDialog';

import { fetchTicketScanState, scanTicketBarcode } from './TicketActions';

/**
 * Props accepted by `<TicketScannerQuickAction>`.
 */
interface TicketScannerQuickActionProps {
    /**
     * Whether the signed-in user is permitted to update tickets in this event.
     */
    canUpdateTickets: boolean;

    /**
     * Event for which the ticket is being viewed.
     */
    event: CachedEvent;

    /**
     * Unique ID of the purchase/order being inspected.
     */
    purchaseId: number | string;

    /**
     * Ticket service instance used to inspect scanning capabilities.
     */
    service: TicketService;

    /**
     * Unique ID of the ticket within `purchaseId`.
     */
    ticketId: number | string;
}

/**
 * Quick action button that binds the scanner Server Actions and opens `<TicketScannerDialog>`.
 * Scan history is loaded on demand only when the user opens or refreshes the dialog.
 */
export function TicketScannerQuickAction(props: TicketScannerQuickActionProps) {
    const { canUpdateTickets, event, purchaseId, service, ticketId } = props;

    const fetchAction = fetchTicketScanState.bind(null, event.slug, purchaseId, ticketId);
    const scanAction = service.capabilities.canScanBarcodes && canUpdateTickets
        ? scanTicketBarcode.bind(null, event.slug, purchaseId, ticketId)
        : undefined;

    const disabledReason = !scanAction
        ? (!canUpdateTickets ? 'read-only' : 'no-scanner')
        : undefined;

    return (
        <TicketScannerDialog
            disabledReason={disabledReason}
            fetchAction={fetchAction}
            scanAction={scanAction} />
    );
}
