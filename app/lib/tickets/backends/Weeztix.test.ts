// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DefaultTypeAdapter } from 'ts-sql-query/TypeAdapter';

import { Cache } from '@lib/cache';
import { Weeztix } from './Weeztix';
import { createEncryptedColumnAdapter } from '@lib/database/ColumnCrypto';
import { createWeeztixClient } from '@lib/integrations/weeztix';
import { useMockConnection } from '@lib/database/ConnectionMock';

const kNoopNext: DefaultTypeAdapter = {
    transformValueFromDB: value => value,
    transformValueToDB: value => value,
    transformPlaceholder: () => '',
};

const kOrderNameAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_orders',
    column: 'weeztix_order_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixOrdersWeeztixOrderName',
    anonymizedLabel: '(anonymized)',
});

const kTicketNameAdapter = createEncryptedColumnAdapter({
    table: 'weeztix_tickets',
    column: 'weeztix_ticket_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
    typeName: 'EncryptedWeeztixTicketsWeeztixTicketName',
    anonymizedLabel: '(anonymized)',
});

function encryptOrderName(value: string) {
    return kOrderNameAdapter.transformValueToDB(
        value, 'EncryptedWeeztixOrdersWeeztixOrderName', kNoopNext);
}

function encryptTicketName(value: string) {
    return kTicketNameAdapter.transformValueToDB(
        value, 'EncryptedWeeztixTicketsWeeztixTicketName', kNoopNext);
}

const mockGetOrder = vi.fn();
const mockUpdateOrderReceiver = vi.fn();

vi.mock('@lib/integrations/weeztix', async importOriginal => {
    const actual = await importOriginal<typeof import('@lib/integrations/weeztix')>();
    return {
        ...actual,
        createWeeztixClient: vi.fn(async () => ({
            getOrder: mockGetOrder,
            updateOrderReceiver: mockUpdateOrderReceiver,
        })),
    };
});

describe('Weeztix', () => {
    const mockConnection = useMockConnection();
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.clearAllMocks();
        Cache.getInstance('TicketProvider').clear();
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        consoleErrorSpy.mockRestore();
    });

    it('exposes structured capabilities reflecting the event configuration', () => {
        const withoutVolunteerTicket = new Weeztix('event-guid-1');
        expect(withoutVolunteerTicket.capabilities).toEqual({
            canCancelOrder: true,
            canCreateOrder: false,
            canFetchOrderDetails: true,
            canManageVolunteerTickets: false,
            canResendConfirmation: true,
            canUpdateOrder: true,
        });

        const withVolunteerTicket = new Weeztix('event-guid-1', 'company-guid', 'ticket-guid');
        expect(withVolunteerTicket.capabilities).toEqual({
            canCancelOrder: true,
            canCreateOrder: false,
            canFetchOrderDetails: true,
            canManageVolunteerTickets: true,
            canResendConfirmation: true,
            canUpdateOrder: true,
        });

        const withShopAndTicket =
            new Weeztix('event-guid-1', 'company-guid', 'ticket-guid', 'shop-guid');
        expect(withShopAndTicket.capabilities).toEqual({
            canCancelOrder: true,
            canCreateOrder: true,
            canFetchOrderDetails: true,
            canManageVolunteerTickets: true,
            canResendConfirmation: true,
            canUpdateOrder: true,
        });
    });

    it('fetches and caches purchase details in the TicketProvider cache', async () => {
        const service = new Weeztix('event-guid-1');

        mockGetOrder.mockResolvedValueOnce({
            guid: 'order-guid-1',
            email: '  jane.doe@example.com  ',
        });

        const first = await service.fetchPurchaseDetails('order-guid-1');
        expect(first).toEqual({ email: 'jane.doe@example.com' });
        expect(createWeeztixClient).toHaveBeenCalledTimes(1);
        expect(mockGetOrder).toHaveBeenCalledWith('order-guid-1');

        expect(Cache.getInstance('TicketProvider').get('weeztix/order/order-guid-1')).toEqual({
            order: { email: 'jane.doe@example.com' },
        });

        const second = await service.fetchPurchaseDetails('order-guid-1');
        expect(second).toEqual({ email: 'jane.doe@example.com' });
        expect(createWeeztixClient).toHaveBeenCalledTimes(1);
        expect(mockGetOrder).toHaveBeenCalledTimes(1);
    });

    it('caches orders that do not have an e-mail address set', async () => {
        const service = new Weeztix('event-guid-1');

        mockGetOrder.mockResolvedValueOnce({
            guid: 'order-guid-2',
            email: null,
        });

        const details = await service.fetchPurchaseDetails('order-guid-2');
        expect(details).toEqual({ email: undefined });
        expect(Cache.getInstance('TicketProvider').has('weeztix/order/order-guid-2')).toBe(true);
    });

    it('returns undefined without poisoning the cache when fetching fails', async () => {
        const service = new Weeztix('event-guid-1');

        mockGetOrder.mockRejectedValueOnce(new Error('Network error'));

        const first = await service.fetchPurchaseDetails('order-guid-3');
        expect(first).toBeUndefined();
        expect(Cache.getInstance('TicketProvider').has('weeztix/order/order-guid-3')).toBe(false);
        expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

        mockGetOrder.mockResolvedValueOnce({
            guid: 'order-guid-3',
            email: 'recovered@example.com',
        });

        const second = await service.fetchPurchaseDetails('order-guid-3');
        expect(second).toEqual({ email: 'recovered@example.com' });
        expect(mockGetOrder).toHaveBeenCalledTimes(2);
    });

    it('updates the order e-mail address and refreshes the TicketProvider cache', async () => {
        const service = new Weeztix('event-guid-1');
        const cache = Cache.getInstance('TicketProvider');

        cache.set('weeztix/order/order-guid-4', {
            order: { email: 'old@example.com' },
        });

        mockUpdateOrderReceiver.mockResolvedValueOnce({
            guid: 'order-guid-4',
            email: 'new@example.com',
        });

        const result = await service.updatePurchaseEmail('order-guid-4', 'new@example.com');
        expect(result).toBe(true);
        expect(mockUpdateOrderReceiver).toHaveBeenCalledWith('order-guid-4', {
            email: 'new@example.com',
        });

        const cached = await service.fetchPurchaseDetails('order-guid-4');
        expect(cached).toEqual({ email: 'new@example.com' });
        expect(mockGetOrder).not.toHaveBeenCalled();
    });

    it('returns false and preserves cached details when updating fails', async () => {
        const service = new Weeztix('event-guid-1');
        const cache = Cache.getInstance('TicketProvider');

        cache.set('weeztix/order/order-guid-5', {
            order: { email: 'existing@example.com' },
        });

        mockUpdateOrderReceiver.mockRejectedValueOnce(new Error('HTTP 403'));

        const result = await service.updatePurchaseEmail('order-guid-5', 'new@example.com');
        expect(result).toBe(false);
        expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
        expect(cache.get('weeztix/order/order-guid-5')).toEqual({
            order: { email: 'existing@example.com' },
        });
    });

    it('decrypts names, resolves fallbacks, filters, and sorts in searchTickets', async () => {
        const service = new Weeztix('event-guid-1');

        mockConnection.expect('selectManyRows', () => [
            {
                id: 'ticket-2',
                purchaseId: 'order-2',
                ticketId: 'type-weekend',
                name: encryptTicketName('Zoe Smith'),
                nickname: undefined,
                orderName: encryptOrderName('Order Owner'),
                ticketName: 'Weekend Pass',
                barcode: 'BC-2',
                purchased: '2026-08-01T10:00:00Z[UTC]',
                cancelled: false,
                complimentary: false,
            },
            {
                id: 'ticket-1',
                purchaseId: 'order-1',
                ticketId: 'type-weekend',
                name: undefined,
                nickname: undefined,
                orderName: encryptOrderName('Alice Smith'),
                ticketName: 'Weekend Pass',
                barcode: 'BC-1',
                purchased: '2026-08-02T10:00:00Z[UTC]',
                cancelled: false,
                complimentary: false,
            },
        ]);
        mockConnection.expect('selectManyRows', () => [
            {
                id: 'purchase-1',
                purchaseId: 'order-3',
                ticketId: 'type-merch',
                name: undefined,
                parentTicketId: 'ticket-parent',
                parentTicketName: encryptTicketName('Bob Smith'),
                nickname: undefined,
                orderName: encryptOrderName('Order Three'),
                ticketName: 'T-Shirt',
                barcode: 'BC-3',
                purchased: '2026-08-03T10:00:00Z[UTC]',
                cancelled: false,
                complimentary: false,
            },
        ]);

        const result = await service.searchTickets({
            query: 'smith',
            limit: 10,
            offset: 0,
            sort: { field: 'holder', direction: 'asc' },
        });

        expect(result).toEqual({
            count: 3,
            results: [
                {
                    id: 'ticket-1',
                    purchaseId: 'order-1',
                    ticketId: 'type-weekend',
                    holder: 'Alice Smith',
                    ticketName: 'Weekend Pass',
                    purchased: '2026-08-02T10:00:00Z[UTC]',
                    cancelled: false,
                    complimentary: false,
                },
                {
                    id: 'purchase-1',
                    purchaseId: 'order-3',
                    ticketId: 'type-merch',
                    holder: 'Bob Smith',
                    ticketName: 'T-Shirt',
                    purchased: '2026-08-03T10:00:00Z[UTC]',
                    cancelled: false,
                    complimentary: false,
                },
                {
                    id: 'ticket-2',
                    purchaseId: 'order-2',
                    ticketId: 'type-weekend',
                    holder: 'Zoe Smith',
                    ticketName: 'Weekend Pass',
                    purchased: '2026-08-01T10:00:00Z[UTC]',
                    cancelled: false,
                    complimentary: false,
                },
            ],
        });
    });

    it('falls back to orderName when the ticket holder name is whitespace-only', async () => {
        const service = new Weeztix('event-guid-1');

        mockConnection.expect('selectManyRows', () => [
            {
                id: 'ticket-ws',
                purchaseId: 'order-ws',
                ticketId: 'type-weekend',
                name: encryptTicketName('   '),
                nickname: undefined,
                orderName: encryptOrderName('Fallback Owner'),
                ticketName: 'Weekend Pass',
                barcode: 'BC-WS',
                purchased: '2026-08-01T10:00:00Z[UTC]',
                cancelled: false,
                complimentary: false,
            },
        ]);
        mockConnection.expect('selectManyRows', () => []);

        const result = await service.searchTickets({
            query: 'fallback',
            limit: 10,
            offset: 0,
        });

        expect(result.count).toBe(1);
        expect(result.results[0].holder).toBe('Fallback Owner');
    });
});
