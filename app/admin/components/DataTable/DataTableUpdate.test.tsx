// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { z } from 'zod/v4';

import type { Column } from './Column';
import { createDataSource } from './createDataSource';
import { withRowModel } from './';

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

describe('DataTable - Update', () => {
    beforeEach(() => resetDataTableMocks());


    it('is able to update a row on desktop', async () => {
        let updateInvokedWith: any = null;
        let updatePreviousInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/update-row', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async update(params, previousParams) {
                updateInvokedWith = params;
                updatePreviousInvokedWith = previousParams;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name', editable: true }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const cell = screen.getByText('Amia Bell');
        fireEvent.doubleClick(cell);

        const input = await screen.findByDisplayValue('Amia Bell');
        fireEvent.change(input, { target: { value: 'Amia Ring' } });
        fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

        await waitFor(() => {
            expect(updateInvokedWith).toEqual({ id: 1, name: 'Amia Ring', role: 'Manager' });
            expect(updatePreviousInvokedWith).toEqual({ id: 1, name: 'Amia Bell', role: 'Manager' });
        });
    });

    it('shows an error if the update fails', async () => {
        const dataSource = createExampleDataSource('test/update-row-fail', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async update(params, previousParams) {
                return false;
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name', editable: true }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const cell = screen.getByText('Amia Bell');
        fireEvent.doubleClick(cell);

        const input = await screen.findByDisplayValue('Amia Bell');
        fireEvent.change(input, { target: { value: 'Amia Ring' } });
        fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

        await waitFor(() => {
            expect(screen.getByText('Failed to update the row')).toBeDefined();
        });
    });

    it('is able to update a row on desktop and apply returned row model', async () => {
        let updateInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/update-row-return-model', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async update(params, previousParams) {
                updateInvokedWith = params;
                // return a modified row model with an extra change (e.g. role updated by server)
                return {
                    ...params,
                    role: 'Lead Manager',
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', editable: true },
            { field: 'role' },
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const cell = screen.getByText('Amia Bell');
        fireEvent.doubleClick(cell);

        const input = await screen.findByDisplayValue('Amia Bell');
        fireEvent.change(input, { target: { value: 'Amia Ring' } });
        fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

        await waitFor(() => {
            expect(updateInvokedWith).toEqual({ id: 1, name: 'Amia Ring', role: 'Manager' });
            // The table should be updated with the returned row model (which has role 'Lead Manager')
            expect(screen.getByText('Lead Manager')).toBeDefined();
        });
    });

    it('is able to update a row on mobile', async () => {
        let updateInvokedWith: any = null;
        let updatePreviousInvokedWith: any = null;

        const dataSource = createExampleDataSource('test/update-row-mobile', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
            async update(params, previousParams) {
                updateInvokedWith = params;
                updatePreviousInvokedWith = previousParams;
                return true;
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name', editable: true }];

        mockDataTableIsMobile.mockReturnValue(true);

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        // Click the actions button to open the menu.
        const actionButtons = screen.getAllByRole('button', { name: 'Actions' });
        expect(actionButtons.length).toBeGreaterThan(0);
        fireEvent.click(actionButtons[0]);

        // After clicking actions, the edit button should be visible.
        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined();
        });

        const editMenuItem = screen.getByRole('button', { name: 'Edit' });
        fireEvent.click(editMenuItem);

        // Edit drawer should open.
        await waitFor(() => {
            expect(screen.getByText('Edit item')).toBeDefined();
        });

        // Edit field value.
        const nameInput = screen.getByLabelText('name');
        expect(nameInput).toBeDefined();
        fireEvent.change(nameInput, { target: { value: 'Amia Ring' } });

        const saveButton = screen.getByRole('button', { name: 'Save' });
        fireEvent.click(saveButton);

        await waitFor(() => {
            expect(updateInvokedWith).toEqual({ id: 1, name: 'Amia Ring', role: 'Manager' });
            expect(updatePreviousInvokedWith).toEqual({ id: 1, name: 'Amia Bell', role: 'Manager' });
        });
    });

    it('disallows updating a frozen row on desktop', async () => {
        type FrozenRowModel = z.infer<typeof kFrozenRowModel>;
        const kFrozenRowModel = withRowModel({
            id: z.number(),
            name: z.string(),
            isFrozen: z.boolean(),
        });

        const dataSource = createDataSource('test/frozen-row-desktop', kFrozenRowModel, {
            async authorize() {},
            async list() {
                return {
                    rowCount: 1,
                    rows: [{ id: 1, name: 'Amia Bell', isFrozen: true }],
                };
            },
            async update() {
                return true;
            },
        });

        const columns: Column<FrozenRowModel>[] = [{ field: 'name', editable: true }];

        renderDataTable({ source: dataSource, columns: columns, frozenColumn: 'isFrozen' }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const cell = screen.getByText('Amia Bell');
        fireEvent.doubleClick(cell);

        // Input should not be displayed because the row is frozen.
        expect(screen.queryByDisplayValue('Amia Bell')).toBeNull();
    });

    it('disallows updating a frozen row on mobile', async () => {
        type FrozenRowModel = z.infer<typeof kFrozenRowModel>;
        const kFrozenRowModel = withRowModel({
            id: z.number(),
            name: z.string(),
            isFrozen: z.boolean(),
        });

        const dataSource = createDataSource('test/frozen-row-mobile', kFrozenRowModel, {
            async authorize() {},
            async list() {
                return {
                    rowCount: 1,
                    rows: [{ id: 1, name: 'Amia Bell', isFrozen: true }],
                };
            },
            async update() {
                return true;
            },
        });

        const columns: Column<FrozenRowModel>[] = [{ field: 'name', editable: true }];

        mockDataTableIsMobile.mockReturnValue(true);

        renderDataTable({ source: dataSource, columns: columns, frozenColumn: 'isFrozen' }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Amia Bell')).toBeDefined();
        });

        const actionButtons = screen.getAllByRole('button', { name: 'Actions' });
        expect(actionButtons.length).toBeGreaterThan(0);
        fireEvent.click(actionButtons[0]);

        await waitFor(() => {
            expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
        });
    });

    it('does not warn about uncontrolled-to-controlled input for undefined fields', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        type SettingsRowModel = z.infer<typeof kSettingsRowModel>;
        const kSettingsRowModel = withRowModel({
            id: z.string(),
            product: z.string(),
            category: z.enum([ 'Regular', 'Hidden' ]).or(z.literal('')).nullish(),
            activityId: z.number().nullish(),
        });

        const dataSource = createDataSource('test/finance-settings-repro', kSettingsRowModel, {
            async authorize() {},
            async list() {
                return {
                    rowCount: 1,
                    rows: [{ id: '1', product: 'Weekend', category: undefined, activityId: undefined }],
                };
            },
            async update() {
                return true;
            },
        });

        const columns: Column<SettingsRowModel>[] = [
            { field: 'product', editable: false },
            {
                field: 'category',
                editable: true,
                type: 'singleSelect',
                valueOptions: [
                    { value: '', label: 'Uncategorised' },
                    { value: 'Regular', label: 'Regular' },
                    { value: 'Hidden', label: 'Hidden' },
                ],
            },
            { field: 'activityId', editable: true, type: 'number' },
        ];

        renderDataTable({ source: dataSource, columns: columns, pageSize: 100, disableSearch: true, defaultSort: { field: 'product', sort: 'asc' }, listViewProps: { primaryField: 'product' } }, { searchParams: '', onUrlUpdate: vi.fn() });

        await waitFor(() => {
            expect(screen.getByText('Weekend')).toBeDefined();
        });

        // Double click the category cell to enter edit mode.
        const cells = screen.getAllByRole('gridcell');
        fireEvent.doubleClick(cells[1]);

        const comboboxes = await screen.findAllByRole('combobox');
        // First combobox in the DOM is the grid cell editor, last is the footer pageSize selector.
        fireEvent.mouseDown(comboboxes[0]);
        const regularOption = await screen.findByRole('option', { name: 'Regular' });
        fireEvent.click(regularOption);

        const calls = errorSpy.mock.calls.map(c => c.join(' '));
        errorSpy.mockRestore();

        const controlledWarning = calls.find(
            msg => msg.includes('uncontrolled input to be controlled'));
        expect(controlledWarning).toBeUndefined();
    });
});
