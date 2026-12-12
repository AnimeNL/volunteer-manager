// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { render } from '@testing-library/react';
import { z } from 'zod/v4';

import { LicenseInfo } from '@mui/x-license';
import { ThemeProvider, createTheme } from '@mui/material/styles';

import type { AuthenticationContext } from '@lib/auth';
import { AccessControl } from '@lib/auth/access';
import { default as DataTable } from './DataTableClient';
import { createDataSource } from './createDataSource';
import { withRowModel } from './';

if (process.env.NEXT_PUBLIC_MUI_LICENSE_KEY)
    LicenseInfo.setLicenseKey(process.env.NEXT_PUBLIC_MUI_LICENSE_KEY);

export const mockDataTableAuth = vi.fn();
export const mockDataTableIsMobile = vi.fn();

/**
 * Resets DataTable's auth and mobile mocks to their default desktop visitor state.
 */
export function resetDataTableMocks(): void {
    mockDataTableAuth.mockReset();
    mockDataTableAuth.mockReturnValue({
        access: new AccessControl({ /* no grants */ }),
        user: {
            id: 9001,
            name: 'John Doe',
            firstName: 'John',
            nameOrFirstName: 'John Doe',
            lastName: 'Doe',
        },
        events: new Map(),
    } satisfies AuthenticationContext);

    mockDataTableIsMobile.mockReset();
    mockDataTableIsMobile.mockReturnValue(false);
}

export type ExampleRowModel = z.infer<typeof kExampleRowModel>;
export const kExampleRowModel = withRowModel({
    id: z.number(),
    name: z.string(),
    role: z.string(),
});

export const kExampleRowData: ExampleRowModel[] = [
    { id:  1, name: 'Amia Bell', role: 'Manager' },
    { id:  2, name: 'Chi Diara', role: 'Engineer' },
    { id:  3, name: 'Elias Finch', role: 'Sales' },
    { id:  4, name: 'Gaya Harper', role: 'Admin' },
    { id:  5, name: 'Ivan Jones', role: 'Production' },
    { id:  6, name: 'Kaelo Lee', role: 'Hardware' },
    { id:  7, name: 'Maya Nguyen', role: 'Controller' },
    { id:  8, name: 'Omar Patel', role: 'Auditor' },
    { id:  9, name: 'Quinn Reyes', role: 'Legal' },
    { id: 10, name: 'Sachi Tanaka', role: 'Design' },
    { id: 11, name: 'Uma Varma', role: 'Associate' },
    { id: 12, name: 'Wren Xavier', role: 'Executive' },
    { id: 13, name: 'Yara Zale', role: 'Marketing' },
];

type ExampleDataSourceConfig = Parameters<typeof createDataSource<typeof kExampleRowModel>>[2];

/**
 * Creates an example DataTable data source with default no-op `authorize` and paginated `list`.
 */
export function createExampleDataSource(
    id: string,
    overrides: Partial<ExampleDataSourceConfig> = {},
    rows: ExampleRowModel[] = kExampleRowData)
{
    return createDataSource(id, kExampleRowModel, {
        async authorize() { /* no-op */ },
        async list(params) {
            return {
                rowCount: rows.length,
                rows: rows.slice(params.page.offset, params.page.offset + params.page.limit),
            };
        },
        ...overrides,
    });
}

type AnyDataSource = React.ComponentProps<typeof DataTable>['source'];

type RenderDataTableProps<TDataSource extends AnyDataSource> =
    Omit<React.ComponentProps<typeof DataTable<TDataSource>>, 'defaultSort' | 'listViewProps' | 'context'> &
    Partial<Pick<React.ComponentProps<typeof DataTable<TDataSource>>, 'defaultSort' | 'listViewProps'>>;

/**
 * Renders `<DataTable>` wrapped in `<ThemeProvider>` and `<NuqsTestingAdapter>`.
 */
export function renderDataTable<TDataSource extends AnyDataSource>(
    props: RenderDataTableProps<TDataSource>,
    nuqsProps?: Omit<React.ComponentProps<typeof NuqsTestingAdapter>, 'children'>)
{
    const { defaultSort, listViewProps, ...rest } = props;
    const AnyDataTable = DataTable as React.ComponentType<any>;
    return render(
        <ThemeProvider theme={createTheme()}>
            <NuqsTestingAdapter {...nuqsProps}>
                <AnyDataTable
                    defaultSort={defaultSort ?? { field: 'name', sort: 'asc' }}
                    listViewProps={listViewProps ?? { primaryField: 'name' }}
                    {...rest} />
            </NuqsTestingAdapter>
        </ThemeProvider>);
}
