// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAdminContext } from '@lib/auth/AuthenticationTestHelpers';
import { mockForbidden, mockNotFound } from '@lib/test/nextMocks';
import { spyOnRecordedLogs } from '@lib/test/logCapture';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { associatePurchase, cancelPurchase, fetchTicketScanState, scanTicketBarcode }
    from './TicketActions';

const mockCreateTicketService = vi.fn();
const mockExecuteTaskNow = vi.fn();
const mockInvalidateCache = vi.fn();

let currentGrants = 'event.visible,volunteers.tickets';

vi.mock('@lib/auth', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/auth')>();

    return {
        ...actual,
        getAuthenticationContext: async () => buildAdminContext(currentGrants, { id: 7 }),
    };
});

vi.mock('@lib/cache', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/cache')>();
    return {
        ...actual,
        getEvent: async (slug: string) => ({
            id: 42,
            slug,
            shortName: 'AnimeCon 2026',
            tickets: {
                volunteerTicketId: 'vol-ticket-1',
            },
        }),
        invalidateCache: (...args: unknown[]) => mockInvalidateCache(...args),
    };
});

vi.mock('@lib/tickets', () => ({
    createTicketService: (...args: unknown[]) => mockCreateTicketService(...args),
}));

vi.mock('@lib/scheduler', () => ({
    executeTaskNow: (...args: unknown[]) => mockExecuteTaskNow(...args),
}));

describe('TicketActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        currentGrants = 'event.visible,volunteers.tickets';
        mockCreateTicketService.mockReset();
        mockExecuteTaskNow.mockReset();
        mockInvalidateCache.mockReset();
        mockForbidden.mockClear();
        mockNotFound.mockClear();
    });

    it('forbids non-root users from cancelling non-volunteer purchases', async () => {
        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canCancelOrder: true },
            fetchPurchase: async () => ({
                cancelled: false,
                tickets: [ { ticketId: 'visitor-ticket-99', holder: 'Visitor' } ],
            }),
        });

        await expect(cancelPurchase('2026', 'order-1')).rejects.toThrow(
            'NEXT_HTTP_ERROR_FALLBACK;403');
        expect(mockForbidden).toHaveBeenCalledTimes(1);
        expect(mockExecuteTaskNow).not.toHaveBeenCalled();
    });

    it('rejects cancelling a purchase that is already cancelled', async () => {
        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canCancelOrder: true },
            fetchPurchase: async () => ({
                cancelled: true,
                tickets: [ { ticketId: 'vol-ticket-1', holder: 'Alice' } ],
            }),
        });

        const result = await cancelPurchase('2026', 'order-1');
        expect(result).toEqual({
            success: false,
            error: 'This purchase has already been cancelled.',
        });
        expect(mockExecuteTaskNow).not.toHaveBeenCalled();
    });

    it('disassociates linked volunteers and cancels the order via CancelTicketTask', async () => {
        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canCancelOrder: true },
            fetchPurchase: async () => ({
                cancelled: false,
                tickets: [ { ticketId: 'vol-ticket-1', holder: 'Alice' } ],
            }),
        });

        mockConnection.expect('selectOneColumnManyRows', () => [ 101 ]);
        mockExecuteTaskNow.mockResolvedValueOnce(true);

        const result = await cancelPurchase('2026', 'order-1');
        expect(result).toEqual({
            success: true,
            close: true,
            redirect: '/admin/events/2026/tickets/associates/order-1',
            refresh: true,
        });
        expect(mockExecuteTaskNow).toHaveBeenCalledWith({
            taskName: 'CancelTicketTask',
            params: {
                event: '2026',
                orderId: 'order-1',
                reason: 'Manual',
            },
        });
    });

    it('associates a purchase with a volunteer and rejects duplicates', async () => {
        mockCreateTicketService.mockResolvedValue({ id: 'Weeztix' });

        mockConnection.expect('insert', () => 1);
        const created = await associatePurchase('2026', 'order-2', { userId: 55 });
        expect(created).toEqual({
            success: true,
            redirect: '/admin/events/2026/tickets/volunteers/55',
        });

        mockConnection.expect('insert', () => 0);
        const duplicate = await associatePurchase('2026', 'order-2', { userId: 55 });
        expect(duplicate).toEqual({
            success: false,
            error: 'Unable to associate the ticket, do they already have one?',
        });
    });

    it('fetches and refreshes scan state on demand without writing audit logs', async () => {
        const logsSpy = spyOnRecordedLogs().mockImplementation(() => {});
        const mockListOrderScanActions = vi.fn()
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce(undefined);

        mockCreateTicketService.mockResolvedValue({
            id: 'Weeztix',
            capabilities: { canListScanActions: true },
            fetchPurchase: async () => ({
                tickets: [ { id: 'ticket-1', ticketId: 'vol-ticket-1' } ],
            }),
            listOrderScanActions: mockListOrderScanActions,
        });

        const initial = await fetchTicketScanState('2026', 'order-1', 'ticket-1', {});
        expect(initial).toEqual({
            success: true,
            state: {
                entries: [],
                nextDirection: 'in',
                status: 'unscanned',
                statusChangedAt: undefined,
            },
        });
        expect(mockInvalidateCache).not.toHaveBeenCalled();
        expect(mockListOrderScanActions).toHaveBeenCalledWith('order-1', { bypassCache: false });

        const refreshed = await fetchTicketScanState(
            '2026', 'order-1', 'ticket-1', { refresh: true });
        expect(refreshed).toEqual({
            success: true,
            state: {
                entries: [],
                nextDirection: 'in',
                status: 'unscanned',
                statusChangedAt: undefined,
            },
        });
        expect(mockInvalidateCache).toHaveBeenCalledWith('ticket.scans', {
            provider: 'Weeztix',
            purchaseId: 'order-1',
        });
        expect(mockListOrderScanActions).toHaveBeenCalledWith('order-1', { bypassCache: true });

        await expect(fetchTicketScanState('2026', 'order-1', 'other-ticket', {}))
            .rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(mockNotFound).toHaveBeenCalledTimes(1);

        const failed = await fetchTicketScanState('2026', 'order-1', 'ticket-1', {});
        expect(failed).toEqual({
            success: false,
            error: 'Unable to load scan history from the ticketing provider at this time.',
        });
        expect(logsSpy).not.toHaveBeenCalled();

        logsSpy.mockRestore();
    });

    it('enforces ticket guards and attributes ScanTicket logs across volunteer and associate ' +
        'scans', async () =>
    {
        const logsSpy = spyOnRecordedLogs().mockImplementation(() => {});
        const mockScanBarcode = vi.fn().mockResolvedValue(true);
        const mockListOrderScanActions = vi.fn().mockResolvedValue([]);

        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canScanBarcodes: true },
            fetchPurchase: async () => ({
                cancelled: Temporal.Now.zonedDateTimeISO('UTC'),
                tickets: [ { id: 'ticket-1', ticketId: 'vol-ticket-1', barcode: 'BC-1' } ],
            }),
            scanBarcode: mockScanBarcode,
        });

        const cancelled = await scanTicketBarcode(
            '2026', 'order-1', 'ticket-1', { direction: 'in' });
        expect(cancelled).toEqual({
            success: false,
            error: 'Cancelled tickets cannot be scanned.',
        });
        expect(mockScanBarcode).not.toHaveBeenCalled();

        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canScanBarcodes: true },
            fetchPurchase: async () => ({
                tickets: [ { id: 'ticket-1', ticketId: 'vol-ticket-1', barcode: undefined } ],
            }),
            scanBarcode: mockScanBarcode,
        });

        const noBarcode = await scanTicketBarcode(
            '2026', 'order-1', 'ticket-1', { direction: 'in' });
        expect(noBarcode).toEqual({
            success: false,
            error: 'This ticket does not have a barcode to scan.',
        });
        expect(mockScanBarcode).not.toHaveBeenCalled();

        mockCreateTicketService.mockResolvedValue({
            id: 'Weeztix',
            capabilities: { canScanBarcodes: true },
            fetchPurchase: async () => ({
                tickets: [ { id: 'ticket-1', ticketId: 'vol-ticket-1', barcode: 'BC-1' } ],
            }),
            listOrderScanActions: mockListOrderScanActions,
            scanBarcode: mockScanBarcode,
        });

        // Volunteer-associated purchase records ScanTicket with affectedUserId set.
        mockConnection.expect('selectOneColumnManyRows', () => [ 101 ]);
        const volunteerScan = await scanTicketBarcode(
            '2026', 'order-1', 'ticket-1', { direction: 'in' });
        expect(volunteerScan).toEqual({
            success: true,
            state: {
                entries: [],
                nextDirection: 'in',
                status: 'unscanned',
                statusChangedAt: undefined,
            },
        });
        expect(mockScanBarcode).toHaveBeenCalledWith('order-1', 'BC-1', 'in');
        expect(mockListOrderScanActions).toHaveBeenCalledWith('order-1', { bypassCache: true });

        // Unassociated (associate) purchase records ScanTicket without an affectedUserId.
        mockConnection.expect('selectOneColumnManyRows', () => []);
        const associateScan = await scanTicketBarcode(
            '2026', 'order-1', 'ticket-1', { direction: 'out' });
        expect(associateScan).toEqual({
            success: true,
            state: {
                entries: [],
                nextDirection: 'in',
                status: 'unscanned',
                statusChangedAt: undefined,
            },
        });

        expect(logsSpy).toHaveBeenCalledTimes(2);
        const [ volunteerLog, associateLog ] = logsSpy.mock.calls.map(call => call[0]);
        expect(volunteerLog.affectedUserId).toBe(101);
        expect(volunteerLog.parameters).toEqual({
            action: 'in',
            event: 'AnimeCon 2026',
            purchaseId: 'order-1',
        });
        expect(associateLog.affectedUserId).toBeUndefined();
        expect(associateLog.parameters).toEqual({
            action: 'out',
            event: 'AnimeCon 2026',
            purchaseId: 'order-1',
        });

        logsSpy.mockRestore();
    });
});
