# Canonical `<DataTable>` Patterns

## 1. Standalone Context-Scoped Data Source (`*DataSource.ts`)

Use `@app/admin/components/DataTable/server` when defining a data source outside `page.tsx`:

```ts
// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { z } from 'zod/v4';

import type { ExtractRowModel } from '@app/admin/components/DataTable/server';
import { LogBuilder } from '@lib/log';
import { createDataSource, kEventTransformer, kTeamTransformer, withContext, withRowModel }
    from '@app/admin/components/DataTable/server';
import { invalidateCache } from '@lib/cache';
import { requireAuthenticationWithEventAndTeam } from '@lib/auth';
import db, { tItems } from '@lib/database';

/**
 * Data source used to populate and manage the items table.
 */
export const itemsDataSource = createDataSource('admin/event/items', withContext({
    /**
     * Event to which the items belong.
     */
    event: kEventTransformer,

    /**
     * Team managing the items.
     */
    team: kTeamTransformer,

}), withRowModel({
    /**
     * Unique database identifier of the item.
     */
    id: z.number(),

    /**
     * Human-readable title of the item.
     */
    title: z.string(),

    /**
     * Whether the item is currently visible to volunteers.
     */
    visible: z.boolean(),

    /**
     * ISO 8601 timestamp of the most recent update.
     */
    updatedAt: z.string(),

}), {
    async authorize(operation, props, context) {
        await requireAuthenticationWithEventAndTeam(
            props.authenticationContext, context.event.slug, context.team.slug, {
                permission: 'event.items',
                operation,
            });
    },

    async delete(row, props, context) {
        const affectedRows = await db.update(tItems)
            .set({ itemDeleted: db.currentZonedDateTime() })
            .where(tItems.itemId.equals(row.id)
                .and(tItems.eventId.equals(context.event.id))
                .and(tItems.itemDeleted.isNull()))
            .executeUpdate();

        if (affectedRows)
            invalidateCache('event.items', { eventId: context.event.id });

        LogBuilder.for('DeleteItem')
            .withCondition(!!affectedRows)
            .withInitiatorUser(props.user)
            .withSeverity('Warning')
            .record({ event: context.event.shortName, title: row.title });

        return !!affectedRows;
    },

    async list(params, _props, context) {
        const results = await db.selectFrom(tItems)
            .where(tItems.eventId.equals(context.event.id)
                .and(tItems.itemDeleted.isNull())
                .and(tItems.itemTitle.containsInsensitiveIfValue(params.search)))
            .select({
                id: tItems.itemId,
                title: tItems.itemTitle,
                visible: tItems.itemVisible,
                updatedAt: db.dateTimeAsString(tItems.itemUpdated),
            })
            .orderBy(params.sort?.field ?? 'title', params.sort?.sort ?? 'asc')
            .limit(params.page.limit)
                .offset(params.page.offset)
            .executeSelectPage();

        return {
            rowCount: results.count,
            rows: results.data,
        };
    },
});

export type ItemsRowModel = ExtractRowModel<typeof itemsDataSource>;
```

## 2. Columns, Templates & `listViewProps` in `page.tsx`

```tsx
const columns: Column<ItemsRowModel>[] = [
    {
        field: 'title',
        headerName: 'Title',
        flex: 2,

        template: 'text',
        templateProps: {
            href: './items/{id}',
        },
    },
    {
        field: 'visible',
        description: 'Visible to volunteers?',
        sortable: false,
        width: 50,

        template: 'boolean',
        templateProps: {
            tooltips: {
                header: 'Visible to volunteers?',
                falsyValue: 'Hidden from volunteers',
                truthyValue: 'Visible to volunteers',
            },
        },
    },
    {
        field: 'updatedAt',
        headerName: 'Updated',
        width: 185,

        template: 'date',
        templateProps: {
            format: 'YYYY-MM-DD HH:mm',
        },
    },
];

<DataTable columns={columns} source={itemsDataSource}
           context={{ event: event.slug, team: team.slug }}
           defaultSort={{ field: 'title', sort: 'asc' }}
           subject="item" enableFilter
           listViewProps={{
               primaryField: 'title',
               dateField: 'updatedAt',
               linkTemplate: './items/{id}',
           }} />
```

## 3. Custom Cell Supporting Desktop Grid & Mobile `listViewProps` (`*Cells.tsx`)

Only add a `*Cells.tsx` file after asking the user for confirmation:

```tsx
// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

'use client';

import Box from '@mui/material/Box';

/**
 * Displays a colour swatch in mobile list view and a full bar in the desktop grid.
 */
export function SwatchCell(props: { listView?: boolean, row: { colour: string } }) {
    if (props.listView) {
        return (
            <Box sx={{ backgroundColor: props.row.colour,
                       borderRadius: 1,
                       height: 24,
                       width: 24 }} />
        );
    }

    return (
        <Box sx={{ backgroundColor: props.row.colour,
                   borderRadius: 1,
                   flex: 1,
                   height: '1.5em' }} />
    );
}
```
