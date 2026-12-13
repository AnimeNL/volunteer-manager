// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { buildAdminContext } from '@lib/auth/AuthenticationTestHelpers';
import { mockForbidden } from '@lib/test/nextMocks';
import { useMockConnection } from '@lib/database/ConnectionMock';

import { associatePurchase, cancelPurchase, createAssociateTicket } from './TicketActions';

const mockCreateTicketService = vi.fn();
const mockCancelTicketExecuteNow = vi.fn();
const mockCreateTicketExecuteNow = vi.fn();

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
    };
});

vi.mock('@lib/tickets', () => ({
    createTicketService: (...args: unknown[]) => mockCreateTicketService(...args),
}));

vi.mock('@lib/scheduler/tasks/CancelTicketTask', () => ({
    CancelTicketTask: {
        ExecuteNow: (...args: unknown[]) => mockCancelTicketExecuteNow(...args),
    },
}));

vi.mock('@lib/scheduler/tasks/CreateTicketTask', () => ({
    CreateTicketTask: {
        ExecuteNow: (...args: unknown[]) => mockCreateTicketExecuteNow(...args),
    },
}));

describe('TicketActions', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        currentGrants = 'event.visible,volunteers.tickets';
        mockCreateTicketService.mockReset();
        mockCancelTicketExecuteNow.mockReset();
        mockCreateTicketExecuteNow.mockReset();
        mockForbidden.mockClear();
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
        expect(mockCancelTicketExecuteNow).not.toHaveBeenCalled();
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
        expect(mockCancelTicketExecuteNow).not.toHaveBeenCalled();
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
        mockConnection.expect('delete', () => 1);
        mockCancelTicketExecuteNow.mockResolvedValueOnce(true);

        const result = await cancelPurchase('2026', 'order-1');
        expect(result).toEqual({
            success: true,
            close: true,
            redirect: '/admin/events/2026/tickets/associates/order-1',
            refresh: true,
        });
        expect(mockCancelTicketExecuteNow).toHaveBeenCalledWith({
            event: '2026',
            orderId: 'order-1',
            reason: 'Manual',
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

    it('creates an associate ticket via CreateTicketTask', async () => {
        mockCreateTicketService.mockResolvedValueOnce({
            id: 'Weeztix',
            capabilities: { canCreateOrder: true },
            volunteerTicketTypeId: 'vol-ticket-1',
        });
        mockCreateTicketExecuteNow.mockResolvedValueOnce(true);

        const result = await createAssociateTicket('2026', {
            firstName: 'Bob',
            lastName: 'Builder',
            email: 'bob@example.com',
            nickname: 'Bobby',
            function: 'Steward',
            organisation: 'Stewards',
        });

        expect(mockCreateTicketExecuteNow).toHaveBeenCalledWith({
            event: '2026',
            ticketTypeId: 'vol-ticket-1',
            details: {
                firstName: 'Bob',
                lastName: 'Builder',
                email: 'bob@example.com',
                nickname: 'Bobby',
                function: 'Steward',
                organisation: 'Stewards',
            },
        });
        expect(result).toEqual({
            success: true,
            clear: true,
            message: 'The ticket has been created.',
            refresh: true,
        });
    });
});
