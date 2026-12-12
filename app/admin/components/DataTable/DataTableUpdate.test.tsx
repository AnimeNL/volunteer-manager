// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { z } from 'zod/v4';

import { LicenseInfo } from '@mui/x-license';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import type { AuthenticationContext } from '@lib/auth';
import type { Column } from './Column';
import { default as DataTable } from './DataTableClient';
import { AccessControl } from '@lib/auth/access';
import { createDataSource } from './createDataSource';
import { withRowModel } from './';

const mocks = vi.hoisted(() => ({
    authenticationContext: vi.fn(),
    useIsMobile: vi.fn(),
}));

vi.mock('@app/admin/lib/useIsMobile', () => ({
    useIsMobile: () => mocks.useIsMobile(),
}));

vi.mock('@lib/auth', () => ({
    getAuthenticationContext: async () => mocks.authenticationContext(),
}));

describe('DataTable - Update', () => {
    beforeEach(() => {
        if (Object.hasOwn(process.env, 'NEXT_PUBLIC_MUI_LICENSE_KEY'))
            LicenseInfo.setLicenseKey(process.env.NEXT_PUBLIC_MUI_LICENSE_KEY!);

        mocks.authenticationContext.mockReturnValue({
            access: new AccessControl({ /* no grants */ }),
            user: {
                id: 9001,
                name: 'John Doe',
                firstName: 'John',
                nameOrFirstName: 'John Doe',
                lastName: 'Doe'
            },
            events: new Map(),
        } satisfies AuthenticationContext);

        mocks.useIsMobile.mockReturnValue(false);
    });

    afterEach(() => {
        mocks.authenticationContext.mockClear();
        mocks.useIsMobile.mockClear();
    });

    type ExampleRowModel = z.infer<typeof kExampleRowModel>;
    const kExampleRowModel = withRowModel({
        id: z.number(),
        name: z.string(),
        role: z.string(),
    });

    const kExampleRowData: ExampleRowModel[] = [
        { id:  1, name: 'Amia Bell', role: 'Manager' },
        { id:  2, name: 'Chi Diara', role: 'Engineer' },
    ];

    it('is able to update a row on desktop', async () => {
        let updateInvokedWith: any = null;
        let updatePreviousInvokedWith: any = null;

        const dataSource = createDataSource('test/update-row', kExampleRowModel, {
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

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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
        const dataSource = createDataSource('test/update-row-fail', kExampleRowModel, {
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

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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

        const dataSource = createDataSource('test/update-row-return-model', kExampleRowModel, {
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

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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

        const dataSource = createDataSource('test/update-row-mobile', kExampleRowModel, {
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

        mocks.useIsMobile.mockReturnValue(true);

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           frozenColumn="isFrozen"
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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

        mocks.useIsMobile.mockReturnValue(true);

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'name', sort: 'asc' }}
                           frozenColumn="isFrozen"
                           listViewProps={{ primaryField: 'name' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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

        render(
            <ThemeProvider theme={createTheme()}>
                <NuqsTestingAdapter searchParams="" onUrlUpdate={vi.fn()}>
                <DataTable source={dataSource} columns={columns}
                           defaultSort={{ field: 'product', sort: 'asc' }}
                           disableSearch pageSize={100}
                           listViewProps={{ primaryField: 'product' }} />
                </NuqsTestingAdapter>
            </ThemeProvider>
        );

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
