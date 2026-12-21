// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { OrderScanAction, TicketService } from '@lib/tickets';
import { TicketScanSnapshot } from './TicketScanSnapshot';

function zdt(iso: string): Temporal.ZonedDateTime {
    return Temporal.Instant.from(iso).toZonedDateTimeISO('UTC');
}

describe('TicketScanSnapshot', () => {
    it('filters scan actions to matching ticketId while retaining order-level entries',
        async () =>
    {
        const service = {
            listOrderScanActions: vi.fn(async (): Promise<OrderScanAction[]> => [
                {
                    action: 'scan',
                    ticketId: 'ticket-1',
                    submittedAt: zdt('2026-06-12T10:00:00Z'),
                    createdAt: zdt('2026-06-12T10:00:01Z'),
                },
                {
                    action: 'check',
                    ticketId: 'ticket-2',
                    submittedAt: zdt('2026-06-12T09:30:00Z'),
                    createdAt: zdt('2026-06-12T09:30:00Z'),
                },
                {
                    action: 'unscan',
                    submittedAt: zdt('2026-06-12T09:00:00Z'),
                    createdAt: zdt('2026-06-12T09:00:00Z'),
                },
            ]),
        } as unknown as TicketService;

        const snapshot = await TicketScanSnapshot.load(
            service, 'order-1', 'ticket-1', { bypassCache: true });
        expect(service.listOrderScanActions).toHaveBeenCalledWith('order-1', {
            bypassCache: true,
        });
        expect(snapshot).toBeDefined();
        expect(snapshot?.toDialogState().entries).toHaveLength(2);
        expect(snapshot?.toDialogState().entries.map(entry => entry.action)).toEqual([
            'scan',
            'unscan',
        ]);
    });

    it('derives status and nextDirection from the latest scan or unscan toggle, ignoring checks',
        () =>
    {
        const unscanned = new TicketScanSnapshot([
            {
                action: 'check',
                submittedAt: zdt('2026-06-12T08:00:00Z'),
                createdAt: zdt('2026-06-12T08:00:00Z'),
            },
        ]);
        expect(unscanned.status).toBe('unscanned');
        expect(unscanned.statusChangedAt).toBeUndefined();
        expect(unscanned.nextDirection).toBe('in');

        const scannedIn = new TicketScanSnapshot([
            {
                action: 'check',
                submittedAt: zdt('2026-06-12T11:00:00Z'),
                createdAt: zdt('2026-06-12T11:00:00Z'),
            },
            {
                action: 'scan',
                submittedAt: zdt('2026-06-12T09:00:00Z'),
                createdAt: zdt('2026-06-12T09:00:05Z'),
            },
        ]);
        expect(scannedIn.status).toBe('in');
        expect(scannedIn.statusChangedAt).toBe('2026-06-12T09:00:05+00:00[UTC]');
        expect(scannedIn.nextDirection).toBe('out');

        const scannedOut = new TicketScanSnapshot([
            {
                action: 'unscan',
                submittedAt: zdt('2026-06-12T17:00:00Z'),
                createdAt: zdt('2026-06-12T17:00:00Z'),
            },
        ]);
        expect(scannedOut.status).toBe('out');
        expect(scannedOut.nextDirection).toBe('in');
    });

    it('populates delayedSubmittedAt only when submittedAt differs by at least 60 seconds',
        () =>
    {
        const snapshot = new TicketScanSnapshot([
            {
                action: 'scan',
                submittedAt: zdt('2026-06-12T10:00:00Z'),
                createdAt: zdt('2026-06-12T10:00:59Z'),
            },
            {
                action: 'unscan',
                submittedAt: zdt('2026-06-12T09:00:00Z'),
                createdAt: zdt('2026-06-12T09:01:00Z'),
            },
        ]);

        const state = snapshot.toDialogState();
        expect(state.entries[0].delayedSubmittedAt).toBeUndefined();
        expect(state.entries[1].delayedSubmittedAt).toBe('2026-06-12T09:00:00+00:00[UTC]');
    });
});
