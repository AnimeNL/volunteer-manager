// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { Column } from './Column';
import {
    type ExampleRowModel, createExampleDataSource, kExampleRowData, mockDataTableAuth,
    mockDataTableIsMobile, renderDataTable, resetDataTableMocks,
} from './DataTableTestHarness';

vi.mock('@app/admin/lib/useIsMobile', () => ({
    useIsMobile: () => mockDataTableIsMobile(),
}));

vi.mock('@lib/auth', () => ({
    getAuthenticationContext: async () => mockDataTableAuth(),
}));

describe('DataTable - Delete', () => {
    beforeEach(() => resetDataTableMocks());


    it('is able to delete a row on desktop', async () => {
        let deleteInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/delete-row', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async delete(params) {
                deleteInvokedWith = params;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const deleteButtons = screen.getAllByRole('button', { name: 'Delete this item' });
        expect(deleteButtons.length).toBeGreaterThan(0);
        fireEvent.click(deleteButtons[0]);

        await waitFor(() => {
            expect(screen.getByText('Delete this item?')).toBeDefined();
        });

        const confirmButton = screen.getByRole('button', { name: 'Delete' });
        fireEvent.click(confirmButton);

        await waitFor(() => {
            expect(deleteInvokedWith).toEqual({ id: 1, name: 'Amia Bell', role: 'Manager' });
        });
    });

    it('is able to delete a row on mobile', async () => {
        let deleteInvokedWith: any = undefined;

        const dataSource = createExampleDataSource('test/delete-row-mobile', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async delete(params) {
                deleteInvokedWith = params;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        mockDataTableIsMobile.mockReturnValue(true);

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        // On mobile, the row actions IconButton with MoreVert should be present.
        const actionButtons = screen.getAllByRole('button', { name: 'Actions' });
        expect(actionButtons.length).toBeGreaterThan(0);
        fireEvent.click(actionButtons[0]);

        // After clicking the action button, the menu items "Edit" and "Delete" should be shown.
        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Delete' })).toBeDefined();
        });

        const deleteMenuItem = screen.getByRole('button', { name: 'Delete' });
        fireEvent.click(deleteMenuItem);

        // Clicking delete menu item should open the confirmation dialog.
        await waitFor(() => {
            expect(screen.getByText('Delete this item?')).toBeDefined();
        });

        const confirmButton = screen.getByRole('button', { name: 'Delete' });
        fireEvent.click(confirmButton);

        await waitFor(() => {
            expect(deleteInvokedWith).toEqual({ id: 1, name: 'Amia Bell', role: 'Manager' });
        });
    });
});
