// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { Suspense } from 'react';

import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import QrCodeScannerOutlinedIcon from '@mui/icons-material/QrCodeScannerOutlined';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { CachedEvent } from '@lib/cache';
import type { TicketService } from '@lib/tickets';
import { LocalDateTime } from '@app/admin/components/LocalDateTime';
import { TicketScanSnapshot } from './TicketScanSnapshot';
import { TicketScannerDialog } from './TicketScannerDialog';

import { refreshTicketScanActions, scanTicketBarcode } from './TicketActions';

/**
 * Props accepted by `<TicketScanStatusValue>`.
 */
interface TicketScanStatusValueProps {
    /**
     * Unique ID of the purchase/order being inspected.
     */
    purchaseId: number | string;

    /**
     * Ticket service instance used to fetch scan actions.
     */
    service: TicketService;

    /**
     * Unique ID of the ticket within `purchaseId`.
     */
    ticketId: number | string;
}

/**
 * Server Component displaying a compact scan status chip (and last transition timestamp) inside
 * `<PurchaseSummary>`’s `<KeyValueList>`.
 */
export async function TicketScanStatusValue(props: TicketScanStatusValueProps) {
    const snapshot = await TicketScanSnapshot.load(
        props.service, props.purchaseId, props.ticketId);

    if (!snapshot) {
        return (
            <Typography variant="body2" color="error">
                Unable to load
            </Typography>
        );
    }

    if (snapshot.status === 'unscanned') {
        return (
            <Chip size="small" variant="outlined" label="Not scanned yet"
                  sx={{ color: 'text.secondary' }} />
        );
    }

    const isScannedIn = snapshot.status === 'in';
    return (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip
                size="small"
                variant="outlined"
                color={isScannedIn ? 'success' : 'warning'}
                label={isScannedIn ? 'Scanned in' : 'Scanned out'} />
            { !!snapshot.statusChangedAt &&
                <Typography variant="body2" color="text.secondary">
                    <LocalDateTime dateTime={snapshot.statusChangedAt} fixedWidth
                                   format="YYYY-MM-DD HH:mm:ss" />
                </Typography> }
        </Stack>
    );
}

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
     * Ticket service instance used to fetch scan actions.
     */
    service: TicketService;

    /**
     * Unique ID of the ticket within `purchaseId`.
     */
    ticketId: number | string;
}

/**
 * Quick action button streamed via `<Suspense>` so `<ActionBar>` renders immediately while scan
 * state loads on the server.
 */
export function TicketScannerQuickAction(props: TicketScannerQuickActionProps) {
    return (
        <Suspense
            fallback={
                <Button startIcon={ <QrCodeScannerOutlinedIcon /> } size="small"
                        variant="outlined" color="inherit" disabled>
                    Scanner
                </Button>
            }>
            <TicketScannerQuickActionLoader {...props} />
        </Suspense>
    );
}

/**
 * Loads the ticket’s scan snapshot on the server and binds the scanner Server Actions before
 * rendering `<TicketScannerDialog>`.
 */
async function TicketScannerQuickActionLoader(props: TicketScannerQuickActionProps) {
    const { canUpdateTickets, event, purchaseId, service, ticketId } = props;

    const snapshot = await TicketScanSnapshot.load(service, purchaseId, ticketId);
    const refreshAction = refreshTicketScanActions.bind(null, event.slug, purchaseId);
    const scanAction = service.capabilities.canScanBarcodes && canUpdateTickets
        ? scanTicketBarcode.bind(null, event.slug, purchaseId, ticketId)
        : undefined;

    const disabledReason = !scanAction
        ? (!canUpdateTickets ? 'read-only' : 'no-scanner')
        : undefined;

    return (
        <TicketScannerDialog
            disabledReason={disabledReason}
            refreshAction={refreshAction}
            scanAction={scanAction}
            state={snapshot?.toDialogState()} />
    );
}
