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

describe('DataTable', () => {
    beforeEach(() => resetDataTableMocks());


    it('is able to list rows using the data source in regular view', async () => {
        let dataSourceListInvoked = false;

        const dataSource = createExampleDataSource('test/list-rows-regular', {
            async authorize(operation, props, context) { /* no-op */ },
            async list(params) {
                dataSourceListInvoked = true;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            {
                field: 'name',
                headerName: 'NameHeader',
            }
        ];

        renderDataTable({ source: dataSource, columns: columns });

        // The table's headers are expected to be available immediately, although listing the data
        // from the data source is an asynchronous operation that has to be waited for.
        expect(screen.getByText('NameHeader')).toBeDefined();
        expect(() => screen.getByText('Amia Bell')).toThrow();

        // The data will be made available asynchronously. Wait for it.
        await waitFor(() => {
            expect(screen.getByText('Quinn Reyes')).toBeDefined();
        });

        expect(dataSourceListInvoked).toBeTruthy();
    });

    it('is able to list rows using the data source in responsive view', async () => {
        let dataSourceListInvoked = false;

        const dataSource = createExampleDataSource('test/list-rows-responsive', {
            async authorize(operation, props, context) { /* no-op */ },
            async list(params) {
                dataSourceListInvoked = true;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            {
                field: 'name',
                headerName: 'NameHeader',
            }
        ];

        mockDataTableIsMobile.mockReturnValue(true);

        renderDataTable({ source: dataSource, columns: columns, listViewProps: { primaryField: 'role' } });

        // The table's columns are not shown in mobile view as we display a list of items instead,
        // whereas the data will be shown, but will be streamed in asynchronously.
        expect(() => screen.getByText('NameHeader')).toThrow();
        expect(() => screen.getByText('Maya Nguyen')).toThrow();
        expect(() => screen.getByText('Controller')).toThrow();

        // The data will be made available asynchronously. Wait for it. Even though `columns` wants
        // to display the name, this is overridden by `listViewProps` for responsive view.
        await waitFor(() => {
            expect(screen.getByText('Controller')).toBeDefined();
        });

        expect(dataSourceListInvoked).toBeTruthy();
    });

    it('respects the sort and order query parameters from the URL', async () => {
        let requestedSort: any;

        const dataSource = createExampleDataSource('test/sort-query-param', {
            async authorize() {},
            async list(params) {
                requestedSort = params.sort;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', headerName: 'NameHeader' },
            { field: 'role', headerName: 'RoleHeader' }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?sort=role&order=desc' });

        await waitFor(() => {
            expect(requestedSort).toBeDefined();
        });

        expect(requestedSort).toEqual({ field: 'role', direction: 'desc' });
    });

    it('does not respect sort URL query parameters when disableQueryParams is set', async () => {
        let requestedSort: any;

        const dataSource = createExampleDataSource('test/sort-disable-query-params', {
            async authorize() {},
            async list(params) {
                requestedSort = params.sort;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', headerName: 'NameHeader' },
            { field: 'role', headerName: 'RoleHeader' }
        ];

        renderDataTable({ source: dataSource, columns: columns, disableQueryParams: true }, { searchParams: '?sort=role&order=desc' });

        await waitFor(() => {
            expect(requestedSort).toBeDefined();
        });

        expect(requestedSort).toEqual({ field: 'name', direction: 'asc' });
    });

    it('updates URL query parameters when sorting is changed', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/sort-url-update', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', headerName: 'NameHeader' },
            { field: 'role', headerName: 'RoleHeader' }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '', onUrlUpdate: onUrlUpdate });

        const columnHeader = screen.getByText('RoleHeader');
        fireEvent.click(columnHeader);

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.get('sort')).toBe('role');
        expect(lastCall.searchParams.has('order')).toBeFalsy();
    });

    it('removes sort query parameters when they match default values', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/sort-default-remove', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', headerName: 'NameHeader' },
            { field: 'role', headerName: 'RoleHeader' }
        ];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?sort=role&order=desc', onUrlUpdate: onUrlUpdate });

        const columnHeader = screen.getByText('NameHeader');
        fireEvent.click(columnHeader);

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.has('sort')).toBeFalsy();
        expect(lastCall.searchParams.has('order')).toBeFalsy();
    });

    it('correctly toggles sorting of the default column when defaultOrder is desc', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/sort-desc-toggle', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [
            { field: 'name', headerName: 'NameHeader' },
            { field: 'role', headerName: 'RoleHeader' }
        ];

        renderDataTable({ source: dataSource, columns: columns, defaultSort: { field: 'name', sort: 'desc' } }, { searchParams: '', onUrlUpdate: onUrlUpdate });

        const columnHeader = screen.getByText('NameHeader');
        fireEvent.click(columnHeader);

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.has('sort')).toBeFalsy();
        expect(lastCall.searchParams.get('order')).toBe('asc');
    });
});
