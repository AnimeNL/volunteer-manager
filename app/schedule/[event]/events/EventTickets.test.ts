// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { EventTickets } from './EventTickets';
import { buildTestEvent } from '@lib/test/eventState';

const mockCreateTicketService = vi.fn();
const mockIsTicketServiceConfigured = vi.fn();

vi.mock('@lib/tickets', () => ({
    createTicketService: (...args: unknown[]) => mockCreateTicketService(...args),
    isTicketServiceConfigured: (...args: unknown[]) => mockIsTicketServiceConfigured(...args),
}));

function ticket(id: number, holder: string | undefined, purchaseId: string, cancelled = false) {
    return { id, holder, purchaseId, cancelled };
}

describe('EventTickets', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('merges active tickets sharing the same name and order number', async () => {
        mockIsTicketServiceConfigured.mockReturnValue(true);
        mockCreateTicketService.mockResolvedValue({
            formatPurchaseId: (purchaseId: string) => `AC-${purchaseId}`,
            listTicketConfigurations: vi.fn().mockResolvedValue([ {
                activityId: 43529,
                id: 285,
                name: 'Ramen Workshop - Standard',
                ticketTypeId: 'type-285',
            } ]),
            listTicketsForType: vi.fn().mockResolvedValue([
                ticket(1, 'Anna de Vries', '412'),
                ticket(2, ' Anna de Vries ', '412'),
                ticket(3, 'Anna de Vries', '412'),
                ticket(4, 'Anna de Vries', '412', /* cancelled= */ true),
                ticket(5, 'Daan Bakker', '331'),
                ticket(6, 'Daan Bakker', '889'),
                ticket(7, 'Daan Bakker', '889'),
                ticket(8, 'Bram van der Berg', '412'),
                ticket(9, '   ', '500'),
                ticket(10, undefined, '500'),
            ]),
        });

        const result = await new EventTickets(buildTestEvent({ id: 2027 })).getHolders(
            43529, 'Ramen Workshop', 285);

        expect(result).toEqual({
            productName: 'Standard',
            totalTickets: 9,
            holders: [
                { count: 3, id: '1', name: 'Anna de Vries', orderNumber: 'AC-412' },
                { count: 1, id: '8', name: 'Bram van der Berg', orderNumber: 'AC-412' },
                { count: 1, id: '5', name: 'Daan Bakker', orderNumber: 'AC-331' },
                { count: 2, id: '6', name: 'Daan Bakker', orderNumber: 'AC-889' },
                { count: 2, id: '9', name: 'Unknown holder', orderNumber: 'AC-500' },
            ],
        });
    });
});
