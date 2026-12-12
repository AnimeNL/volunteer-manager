// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { CachedEvent } from '@lib/cache';
import { getEventTicketHolders } from './eventTicketData';

const mockCreateTicketService = vi.fn();
const mockIsTicketServiceConfigured = vi.fn();

vi.mock('@lib/tickets', () => ({
    createTicketService: (...args: unknown[]) => mockCreateTicketService(...args),
    isTicketServiceConfigured: (...args: unknown[]) => mockIsTicketServiceConfigured(...args),
}));

function buildMockEvent(id: number): Pick<CachedEvent, 'id' | 'integrations' | 'tickets'> {
    return {
        id,
        integrations: {},
        tickets: undefined,
    };
}

describe('getEventTicketHolders', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('merges active tickets sharing the same name and order number', async () => {
        mockIsTicketServiceConfigured.mockReturnValue(true);
        mockCreateTicketService.mockResolvedValue({
            formatPurchaseId: (purchaseId: string) => `AC-${purchaseId}`,
            listTicketConfigurations: vi.fn().mockResolvedValue([
                {
                    activityId: 43529,
                    id: 285,
                    name: 'Ramen Workshop - Standard',
                    ticketTypeId: 'type-285',
                },
            ]),
            listTicketsForType: vi.fn().mockResolvedValue([
                { id: 1, holder: 'Anna de Vries', purchaseId: '412', cancelled: false },
                { id: 2, holder: ' Anna de Vries ', purchaseId: '412', cancelled: false },
                { id: 3, holder: 'Anna de Vries', purchaseId: '412', cancelled: false },
                { id: 4, holder: 'Anna de Vries', purchaseId: '412', cancelled: true },
                { id: 5, holder: 'Daan Bakker', purchaseId: '331', cancelled: false },
                { id: 6, holder: 'Daan Bakker', purchaseId: '889', cancelled: false },
                { id: 7, holder: 'Daan Bakker', purchaseId: '889', cancelled: false },
                { id: 8, holder: 'Bram van der Berg', purchaseId: '412', cancelled: false },
                { id: 9, holder: '   ', purchaseId: '500', cancelled: false },
                { id: 10, holder: undefined, purchaseId: '500', cancelled: false },
            ]),
        });

        const result = await getEventTicketHolders(
            buildMockEvent(2027), 43529, 'Ramen Workshop', 285);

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
