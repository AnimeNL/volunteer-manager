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

describe('DataTable - Create', () => {
    beforeEach(() => resetDataTableMocks());


    it('is able to create a row via the footer button on desktop', async () => {
        let createInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/create-row-desktop', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async create(row) {
                createInvokedWith = row;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
            { field: 'role', editable: true }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        // The button should be in the footer.
        const createBtn = screen.getByRole('button', { name: 'Create' });
        expect(createBtn).toBeDefined();

        // Click create button.
        fireEvent.click(createBtn);

        // Dialog should open.
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Create item' })).toBeDefined();
        });

        // Fill form.
        const nameInput = screen.getByLabelText('name');
        const roleInput = screen.getByLabelText('role');
        fireEvent.change(nameInput, { target: { value: 'Zod Expert' } });
        fireEvent.change(roleInput, { target: { value: 'Tester' } });

        const submitBtn = screen.getByRole('button', { name: 'Create' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(createInvokedWith).toEqual({ name: 'Zod Expert', role: 'Tester' });
        });
    });

    it('is able to create a row via the header button on desktop', async () => {
        let createInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/create-row-header-desktop', {
            async authorize() {},
            async delete() { return true; },
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async create(row) {
                createInvokedWith = row;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
            { field: 'role', editable: true }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        // The button should be in the header.
        const createBtn = screen.getByRole('button', { name: 'Create a new item' });
        expect(createBtn).toBeDefined();

        // Click create button.
        fireEvent.click(createBtn);

        // Dialog should open.
        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Create item' })).toBeDefined();
        });

        // Fill form.
        const nameInput = screen.getByLabelText('name');
        const roleInput = screen.getByLabelText('role');
        fireEvent.change(nameInput, { target: { value: 'Header Expert' } });
        fireEvent.change(roleInput, { target: { value: 'Tester' } });

        const submitBtn = screen.getByRole('button', { name: 'Create' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(createInvokedWith).toEqual({ name: 'Header Expert', role: 'Tester' });
        });
    });

    it('is able to create a row via the reorder header button on desktop', async () => {
        let createInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/create-row-reorder-desktop', {
            async authorize() {},
            async reorder() { return true; },
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async create(row) {
                createInvokedWith = row;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
            { field: 'role', editable: true }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        // The button should be in the reorder header.
        const createButtons = screen.getAllByRole('button', { name: 'Create a new item' });
        expect(createButtons.length).toBe(1);

        fireEvent.click(createButtons[0]);

        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Create item' })).toBeDefined();
        });

        const nameInput = screen.getByLabelText('name');
        const roleInput = screen.getByLabelText('role');
        fireEvent.change(nameInput, { target: { value: 'Reorder Expert' } });
        fireEvent.change(roleInput, { target: { value: 'Tester' } });

        const submitBtn = screen.getByRole('button', { name: 'Create' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(createInvokedWith).toEqual({ name: 'Reorder Expert', role: 'Tester' });
        });
    });

    it('renders a single create button in header when both reorder and delete are enabled', async () => {
        const dataSource = createExampleDataSource('test/create-row-reorder-delete', {
            async authorize() {},
            async delete() { return true; },
            async reorder() { return true; },
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async create() { return true; },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
            { field: 'role', editable: true }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const createButtons = screen.getAllByRole('button', { name: 'Create a new item' });
        expect(createButtons.length).toBe(1);
    });

    it('is able to create a row via the footer button on mobile', async () => {
        let createInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/create-row-mobile', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async create(row) {
                createInvokedWith = row;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
        ];

        mockDataTableIsMobile.mockReturnValue(true);

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const createBtn = screen.getByRole('button', { name: 'Add item' });
        expect(createBtn).toBeDefined();

        fireEvent.click(createBtn);

        await waitFor(() => {
            expect(screen.getByRole('heading', { name: 'Create item' })).toBeDefined();
        });

        const nameInput = screen.getByLabelText('name');
        fireEvent.change(nameInput, { target: { value: 'Jack Reacher' } });

        const submitBtn = screen.getByRole('button', { name: 'Create' });
        fireEvent.click(submitBtn);

        await waitFor(() => {
            expect(createInvokedWith).toEqual({ name: 'Jack Reacher' });
        });
    });
});
