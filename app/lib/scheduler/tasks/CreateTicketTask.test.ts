// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { CreateTicketTask } from './CreateTicketTask';
import { TaskContext } from '../TaskContext';
import { useMockConnection } from '@lib/database/ConnectionMock';

const mockCreateTicketService = vi.fn();
const mockCreateTicket = vi.fn();
const mockGetOrder = vi.fn();

vi.mock('@lib/tickets', () => ({
    createTicketService: (...args: unknown[]) => mockCreateTicketService(...args),
}));

vi.mock('@lib/integrations/weeztix', () => ({
    createWeeztixClient: async () => ({
        metaFirstNameId: 'meta-first-name',
        metaLastNameId: 'meta-last-name',
        metaFunctionId: 'meta-function',
        metaOrganisationId: 'meta-organisation',
        metaNicknameId: 'meta-nickname',
        createTicket: (...args: unknown[]) => mockCreateTicket(...args),
        getOrder: (...args: unknown[]) => mockGetOrder(...args),
    }),
}));

describe('CreateTicketTask', () => {
    const mockConnection = useMockConnection();

    beforeEach(() => {
        mockCreateTicketService.mockReset();
        mockCreateTicket.mockReset();
        mockGetOrder.mockReset();
    });

    function createTask() {
        const context = TaskContext.forEphemeralTask('CreateTicketTask', {});
        return new CreateTicketTask(context);
    }

    const baseParams = {
        event: '2026',
        ticketTypeId: 'volunteer-type-guid',
        userId: 101,
        details: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane@example.com',
            function: 'Steward',
            organisation: 'Stewards',
        },
    };

    const eventRow = {
        eventId: 42,
        shopGuid: 'shop-guid-1',
        guestTicketGuid: null,
        vendorTicketGuid: null,
        volunteerTicketGuid: 'volunteer-type-guid',
    };

    it('skips creating a ticket when the volunteer is no longer accepted', async () => {
        mockCreateTicketService.mockResolvedValueOnce({ id: 'Weeztix', eventId: 'event-guid-1' });
        mockConnection.expect('selectOneRow', () => eventRow);
        mockConnection.expect('selectOneColumnOneRow', () => 0);

        const task = createTask();
        const result = await task.execute(baseParams);

        expect(result).toBe(true);
        expect(mockCreateTicket).not.toHaveBeenCalled();
    });

    it('skips creating a ticket when the volunteer already holds an active ticket', async () => {
        const mockService = {
            id: 'Weeztix',
            eventId: 'event-guid-1',
            listVolunteerTickets: vi.fn().mockResolvedValue(new Map([
                [ 101, { purchaseId: 'existing-order-1', cancelled: false } ],
            ])),
        };

        mockCreateTicketService.mockResolvedValue(mockService);
        mockConnection.expect('selectOneRow', () => eventRow);
        mockConnection.expect('selectOneColumnOneRow', () => 1);

        const task = createTask();
        const result = await task.execute(baseParams);

        expect(result).toBe(true);
        expect(mockCreateTicket).not.toHaveBeenCalled();
    });

    it('issues a new ticket and upserts the association when prior ticket was cancelled',
        async () =>
    {
        const mockService = {
            id: 'Weeztix',
            eventId: 'event-guid-1',
            listVolunteerTickets: vi.fn().mockResolvedValue(new Map([
                [ 101, { purchaseId: 'cancelled-order-1', cancelled: true } ],
            ])),
        };

        mockCreateTicketService.mockResolvedValue(mockService);
        mockCreateTicket.mockResolvedValueOnce({ order_id: 'new-order-1' });
        mockGetOrder.mockResolvedValueOnce({
            guid: 'new-order-1',
            status: 'paid',
            created_at: '2026-05-01T10:00:00Z',
            updated_at: '2026-05-01T10:00:00Z',
            tickets: [
                {
                    guid: 'new-ticket-1',
                    ticket_number: 'BARCODE-1',
                    ticket: { guid: 'volunteer-type-guid' },
                    created_at: '2026-05-01T10:00:00Z',
                    updated_at: '2026-05-01T10:00:00Z',
                },
            ],
        });

        mockConnection.expect('selectOneRow', () => eventRow);
        mockConnection.expect('selectOneColumnOneRow', () => 1);
        mockConnection.expect('beginTransaction');
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const task = createTask();
        const result = await task.execute(baseParams);

        expect(result).toBe(true);
        expect(mockCreateTicket).toHaveBeenCalledTimes(1);
    });

    it('persists a stub order and volunteer association when getOrder fails after creation',
        async () =>
    {
        const mockService = {
            id: 'Weeztix',
            eventId: 'event-guid-1',
            listVolunteerTickets: vi.fn().mockResolvedValue(new Map()),
        };

        mockCreateTicketService.mockResolvedValue(mockService);
        mockCreateTicket.mockResolvedValueOnce({ order_id: 'created-order-2' });
        mockGetOrder.mockRejectedValueOnce(new Error('HTTP 502 Bad Gateway'));

        mockConnection.expect('selectOneRow', () => eventRow);
        mockConnection.expect('selectOneColumnOneRow', () => 1);
        mockConnection.expect('beginTransaction');
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('insert', () => 1);
        mockConnection.expect('commit');

        const task = createTask();
        const result = await task.execute(baseParams);

        expect(result).toBe(false);
        expect(mockCreateTicket).toHaveBeenCalledTimes(1);
        expect(mockGetOrder).toHaveBeenCalledWith('created-order-2');
    });
});
