// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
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

describe('DataTable - Pagination', () => {
    beforeEach(() => resetDataTableMocks());


    it.each([ true, false ])('is able to navigate through the results (isMobile=%s)', async p => {
        const dataSource = createExampleDataSource(`test/navigate-rows-${p}`, {
            async authorize(operation, props, context) { /* no-op */ },
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        mockDataTableIsMobile.mockReturnValue(p);

        renderDataTable({ source: dataSource, columns: columns, pageSize: 10 });

        // The data's first page will be made available asynchronously. Wait for it.
        await waitFor(() => {
            expect(screen.getByText('Quinn Reyes')).toBeDefined();
        });

        // The first ten rows are expected to be displayed, but not our target (ID 12):
        expect(screen.getByText('Sachi Tanaka')).toBeDefined();
        expect(() => screen.getByText('Wren Xavier')).toThrow();

        fireEvent.click(screen.getByTestId('navigate-next'));

        // The remaining rows are now displayed, which means the first ones have been hidden:
        await waitFor(() => {
            expect(() => screen.getByText('Sachi Tanaka')).toThrow();
            expect(screen.getByText('Wren Xavier')).toBeDefined();
        });

        fireEvent.click(screen.getByTestId('navigate-back'));

        // And we expect to be back to the first ten rows in the view:
        await waitFor(() => {
            expect(screen.getByText('Sachi Tanaka')).toBeDefined();
            expect(() => screen.getByText('Wren Xavier')).toThrow();
        });
    });

    it('respects the page query parameter from the URL', async () => {
        let requestedPage: { offset: number; limit: number } | undefined;

        const dataSource = createExampleDataSource('test/page-query-param', {
            async authorize() {},
            async list(params) {
                requestedPage = params.page;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns, pageSize: 10 }, { searchParams: '?page=2' });

        await waitFor(() => {
            expect(requestedPage).toBeDefined();
        });

        expect(requestedPage!.offset).toBe(10);
        expect(requestedPage!.limit).toBe(10);
    });

    it('respects the pageSize query parameter from the URL', async () => {
        let requestedPage: { offset: number; limit: number } | undefined;

        const dataSource = createExampleDataSource('test/pagesize-query-param', {
            async authorize() {},
            async list(params) {
                requestedPage = params.page;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?pageSize=25' });

        await waitFor(() => {
            expect(requestedPage).toBeDefined();
        });

        expect(requestedPage!.offset).toBe(0);
        expect(requestedPage!.limit).toBe(25);
    });

    it('does not respect URL query parameters when disableQueryParams is set', async () => {
        let requestedPage: { offset: number; limit: number } | undefined;

        const dataSource = createExampleDataSource('test/disable-query-params', {
            async authorize() {},
            async list(params) {
                requestedPage = params.page;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns, disableQueryParams: true }, { searchParams: '?page=1&pageSize=25' });

        await waitFor(() => {
            expect(requestedPage).toBeDefined();
        });

        expect(requestedPage!.offset).toBe(0);
        expect(requestedPage!.limit).toBe(50);
    });

    it('removes query parameters when they match default values', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/query-default-values', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?page=2&pageSize=10', onUrlUpdate: onUrlUpdate });

        await waitFor(() => {
            expect(screen.getByText('Yara Zale')).toBeDefined();
        });

        fireEvent.click(screen.getByTestId('navigate-back'));

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.has('page')).toBeFalsy();
        expect(lastCall.searchParams.get('pageSize')).toBe('10');
    });

    it('updates page to contain the currently visible entry when page size changes', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/query-page-size-adjust', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?page=2&pageSize=10', onUrlUpdate: onUrlUpdate });

        await waitFor(() => {
            expect(screen.getByText('Yara Zale')).toBeDefined();
        });

        const selectCombobox = screen.getByRole('combobox');
        fireEvent.mouseDown(selectCombobox);

        const option = await screen.findByRole('option', { name: '25' });
        fireEvent.click(option);

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.has('page')).toBeFalsy();
        expect(lastCall.searchParams.get('pageSize')).toBe('25');
    });

    it('stays on page 2 after navigating without resetting to page 1', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/stay-on-page-2', {
            async authorize() {},
            async list(params) {
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns, pageSize: 10 }, { onUrlUpdate });

        await waitFor(() => {
            expect(screen.getByText('Quinn Reyes')).toBeDefined();
        });

        fireEvent.click(screen.getByTestId('navigate-next'));

        await waitFor(() => {
            expect(screen.getByText('Wren Xavier')).toBeDefined();
        });

        // Wait past MUI DataGrid's chained `debounce(..., 0)` macrotasks (`sortModelChange` ->
        // `debouncedNavigateToStart` -> `debouncedSetPage(0)`).
        await act(async () => {
            await new Promise(resolve => { setTimeout(resolve, 50); });
        });

        expect(screen.getByText('Wren Xavier')).toBeDefined();

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.get('page')).toBe('2');
    });
});
