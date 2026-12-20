---
name: create-data-table
description: >-
  Explains how to introduce or substantially modify an admin <DataTable>, createDataSource()
  definition, or custom *Cells.tsx cell component.
---

# Skill Name: Create or modify a `<DataTable>`

## Instructions & Core Logic
Your objective is to implement or update an admin `<DataTable>` component and its backing
`createDataSource()` definition. When any requirement is unclear, ask the user for confirmation
before writing code.

### 1. Implementing the Data Source (`createDataSource()`)
Co-locate `createDataSource()` in the embedding `page.tsx` unless it is shared across multiple
pages or components (ask for confirmation before extracting a standalone `*DataSource.ts` file).

* **Barrel selection**:
  * Inside `page.tsx`: import `{ DataTable, createDataSource, withContext, withRowModel }` and
    `type { Column, ExtractRowModel }` from `@app/admin/components/DataTable`.
  * Inside a standalone `*DataSource.ts`: import `{ createDataSource, kEventTransformer,
    kTeamTransformer, withContext, withRowModel }` and `type { ExtractRowModel }` from
    `@app/admin/components/DataTable/server` so client table code is excluded.
* **Formatting & naming**: Keep the variable name short (`dataSource` or `<short>DataSource`) so
  `createDataSource('...', withRowModel({` or `withContext({` fits on a single line; if a longer
  identifier or path is unavoidable, extract `const kRowModel = withRowModel({ ... })` (or
  `kContext`) above `createDataSource()`. Add multi-line `/** ... */` JSDoc above every field in
  `withContext()` and `withRowModel()`.
* **Context (`withContext()`)**: Use when the table spans multiple tenants (such as `event` or
  `event` + `team`). Always use `kEventTransformer`, `kTeamTransformer`, and `@lib/ZodHelpers`
  transformers (`kTemporalPlainDate`, `kTemporalZonedDateTime`) where applicable.
* **Authorization (`authorize()`)**: Always required. Call `requireAuthentication*()` from
  `@lib/auth` matching the embedding page's permission, passing `operation` when a CRUD permission
  is used.
* **Listing (`list()`)**: Always required. Filter soft-deleted rows with `*Deleted.isNull()`.
  Pagination (`.limit(params.page.limit).offset(params.page.offset).executeSelectPage()`) and
  case-insensitive search (`.containsInsensitiveIfValue(params.search)`) are usually required,
  though they may be omitted for tables guaranteed to stay under 50 rows (ask when uncertain).
* **Mutations (`create()`, `update()`, `delete()`, `reorder()`)**:
  * Exclusively use soft deletes (`*Deleted: db.currentZonedDateTime()`); `db.deleteFrom()` is
    prohibited.
  * Call `invalidateCache(...)` from `@lib/cache` whenever cached domain state changes.
  * Wrap multi-row `reorder()` updates in `db.transaction(async tx => ...)`.
  * Record a `LogBuilder` entry (using `.withCondition(...)`) on `create()`, `update()`, and
    `delete()`.

### 2. Configuring `<DataTable>` Columns & Mobile View
1. **Match existing columns**: Reuse existing column widths, ordering, and shared cells across the
   admin area. Tell the user whenever a column pattern appears three or more times with inconsistent
   widths/positions or custom cells that could be generalised.
2. **Use built-in templates (`renderCell` and `renderHeader` are prohibited)**: Prefer the seven
   built-in `template` values from `ColumnTemplates.tsx` before considering custom components:
   * `'text'`: supports `template` (`"{title} ({author})"`), `href` (`"./{id}"`), `prefix`,
     `field`, and `defaultValue` (`"···"`). Covers most formatted text and row-link columns.
   * `'date'`: renders a `Temporal` ZDT via `<LocalDateTime>` (`width: 185`; supports `format`,
     `defaultValue`, and `href`).
   * `'boolean'`: fixed `width: 50` centred icon column (`tooltips: { header, truthyValue,
     falsyValue, undefinedValue }`).
   * `'account'`: linked user account via `<InlineAccountLink>` (`noAccountLabel`).
   * `'number'`: numeric value with optional `/ limit` suffix (`limit` field name or number).
   * `'severity'`: fixed `width: 50` severity icon column.
   * `'component'`: renders a custom `'use client'` component (`{ component, headerComponent?,
     componentContext? }`).
3. **Ask before adding custom cell components**: Never create a custom cell component without
   explicit user confirmation. When approved, place it in a `'use client'` `FeatureCells.tsx` file
   (with the 2-line MIT license header) accepting `(props: { context?: ..., listView?: boolean,
   row: ... })` so it renders compactly when reused in mobile `listViewProps`.
4. **Column widths**: Date columns must use `width: 185`. Icon-only (`'boolean'`, `'severity'`, or
   compact icon `'component'`) columns must use `width: 50`. All other columns must define `flex`.
5. **Mobile `listViewProps`**: Always configure `listViewProps` (`primaryField` or
   `primaryTemplate`, plus selective `secondaryField` / `secondaryTemplate`, `dateField`,
   `startComponent`, `endComponent`, or `linkTemplate`) focused strictly on the most relevant
   fields for mobile screens.

## Reference Examples
Read [CanonicalExamples.md](./references/CanonicalExamples.md) when you need a concrete reference
for an inline `page.tsx` table, a standalone `withContext()` `*DataSource.ts`, or a `listView`-aware
`*Cells.tsx` component.
