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

describe('DataTable - Search', () => {
    beforeEach(() => resetDataTableMocks());


    it.each([ 'prominent', 'subtle' ])('is able to use the %s quick search toolbar', async p => {
        const dataSource = createExampleDataSource(`test/search-rows-${p}`, {
            async authorize(operation, props, context) { /* no-op */ },
            async list(params) {
                const filteredExampleRowData = kExampleRowData.filter(({ name }) => {
                    if (!params.search)
                        return true;

                    return name.includes(params.search);
                });

                return {
                    rowCount: filteredExampleRowData.length,
                    rows: filteredExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns, pageSize: 10, search: p as 'prominent' | 'subtle' });

        // The data will be made available asynchronously. Wait for it.
        await waitFor(() => {
            expect(screen.getByText('Quinn Reyes')).toBeDefined();
        });

        // The first ten rows are expected to be displayed, but not our target (ID 12):
        expect(screen.getByText('Sachi Tanaka')).toBeDefined();
        expect(() => screen.getByText('Wren Xavier')).toThrow();

        // Search for "Xavier":
        fireEvent.change(screen.getByRole('searchbox'), {
            target: { value: 'Xavier' },
        });

        // Wait for the filtered data to be made available asynchronously.
        await waitFor(() => {
            expect(screen.getByText('Wren Xavier')).toBeDefined();
        });
    });

    it('respects the search query parameter from the URL', async () => {
        let requestedSearch: string | undefined;

        const dataSource = createExampleDataSource('test/search-query-param', {
            async authorize() {},
            async list(params) {
                requestedSearch = params.search;
                return {
                    rowCount: kExampleRowData.length,
                    rows: kExampleRowData.slice(
                        params.page.offset, params.page.offset + params.page.limit),
                };
            },
        });

        const columns: Column<ExampleRowModel>[] = [{ field: 'name' }];

        renderDataTable({ source: dataSource, columns: columns }, { searchParams: '?q=Xavier' });

        await waitFor(() => {
            expect(requestedSearch).toBeDefined();
        });

        expect(requestedSearch).toBe('Xavier');
    });

    it('updates URL query parameters when searching is changed', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/search-url-update', {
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

        renderDataTable({ source: dataSource, columns: columns, search: 'prominent' }, { searchParams: '', onUrlUpdate: onUrlUpdate });

        await waitFor(() => {
            expect(screen.getByRole('searchbox')).toBeDefined();
        });

        fireEvent.change(screen.getByRole('searchbox'), {
            target: { value: 'Xavier' },
        });

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.get('q')).toBe('Xavier');
    });

    it('removes search query parameters when they are empty', async () => {
        const onUrlUpdate = vi.fn();

        const dataSource = createExampleDataSource('test/search-empty-remove', {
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

        renderDataTable({ source: dataSource, columns: columns, search: 'prominent' }, { searchParams: '?q=Xavier', onUrlUpdate: onUrlUpdate });

        await waitFor(() => {
            expect(screen.getByRole('searchbox')).toBeDefined();
        });

        fireEvent.change(screen.getByRole('searchbox'), {
            target: { value: '' },
        });

        await waitFor(() => {
            expect(onUrlUpdate).toHaveBeenCalled();
        });

        const lastCall = onUrlUpdate.mock.lastCall![0];
        expect(lastCall.searchParams.has('q')).toBeFalsy();
    });
});
