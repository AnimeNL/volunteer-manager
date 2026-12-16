// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

/**
 * Schema metadata for a single database column parsed from `ts-sql.scheme.yaml`.
 */
export interface ColumnSchema {
    name: string;
    type: string;
    nullable: boolean;
    hasDefault: boolean;
    autoIncrement: boolean;
}

/**
 * Schema metadata for a single database table parsed from `ts-sql.scheme.yaml`.
 */
export interface TableSchema {
    name: string;
    type: string;
    columns: ColumnSchema[];
    primaryKeyColumns: string[];
    definition: string;
}

/**
 * Parses `tbls` YAML schema files (`ts-sql.scheme.yaml`) into structured table and column
 * metadata, including `CREATE TABLE` DDL definitions.
 */
export class SchemaParser {
    /**
     * Parses the given `tbls` YAML schema string into an array of `TableSchema` definitions.
     */
    parse(yaml: string): TableSchema[] {
        const lines = yaml.split(/\r?\n/);
        const tableLines = this.#extractTablesLines(lines);
        const blocks = this.#splitTableBlocks(tableLines);

        if (blocks.length === 0)
            throw new Error('Failed to parse any tables from schema YAML.');

        return blocks.map(block => this.#parseTable(block));
    }

    #extractTablesLines(lines: string[]): string[] {
        const startIndex = lines.findIndex(line => line === 'tables:');
        if (startIndex === -1)
            throw new Error('Unable to locate "tables:" section in schema YAML.');

        const result: string[] = [];
        for (let index = startIndex + 1; index < lines.length; index++) {
            const line = lines[index];
            if (/^[a-zA-Z0-9_-]+:/.test(line))
                break;

            result.push(line);
        }

        return result;
    }

    #splitTableBlocks(lines: string[]): string[][] {
        const blocks: string[][] = [];
        let current: string[] | undefined;

        for (const line of lines) {
            if (line.startsWith('- name: ')) {
                if (current)
                    blocks.push(current);

                current = [ line ];
            } else if (current) {
                current.push(line);
            }
        }

        if (current)
            blocks.push(current);

        return blocks;
    }

    #parseTable(lines: string[]): TableSchema {
        const name = lines[0].slice('- name: '.length).trim();
        let type = '';
        let columns: ColumnSchema[] = [];
        let primaryKeyColumns: string[] = [];
        let definition = '';

        for (let index = 1; index < lines.length; index++) {
            const line = lines[index];
            if (line.startsWith('  type: ')) {
                type = line.slice('  type: '.length).trim();
            } else if (line === '  columns:') {
                const section = this.#collectSection(lines, index + 1);
                columns = this.#parseColumns(section.lines);
                index = section.nextIndex - 1;
            } else if (line === '  constraints:') {
                const section = this.#collectSection(lines, index + 1);
                primaryKeyColumns = this.#parsePrimaryKeyColumns(section.lines);
                index = section.nextIndex - 1;
            } else if (line === '  def: |-' || line === '  def: |') {
                const parsed = this.#parseDefinition(lines, index + 1);
                definition = parsed.definition;
                index = parsed.nextIndex - 1;
            }
        }

        return { name, type, columns, primaryKeyColumns, definition };
    }

    #collectSection(
        lines: string[],
        startIndex: number,
    ): { lines: string[]; nextIndex: number } {
        const sectionLines: string[] = [];
        let index = startIndex;

        while (index < lines.length) {
            const line = lines[index];
            if (/^  [a-zA-Z0-9_-]+:/.test(line))
                break;

            sectionLines.push(line);
            index++;
        }

        return { lines: sectionLines, nextIndex: index };
    }

    #parseColumns(lines: string[]): ColumnSchema[] {
        const columns: ColumnSchema[] = [];
        let current: ColumnSchema | undefined;

        for (const line of lines) {
            if (line.startsWith('  - name: ')) {
                if (current)
                    columns.push(current);

                current = {
                    name: line.slice('  - name: '.length).trim(),
                    type: '',
                    nullable: false,
                    hasDefault: false,
                    autoIncrement: false,
                };
            } else if (current) {
                this.#applyColumnProperty(current, line);
            }
        }

        if (current)
            columns.push(current);

        return columns;
    }

    #applyColumnProperty(column: ColumnSchema, line: string): void {
        if (line.startsWith('    type: '))
            column.type = line.slice('    type: '.length).trim();
        else if (line.startsWith('    nullable: '))
            column.nullable = line.slice('    nullable: '.length).trim() === 'true';
        else if (line.startsWith('    default:'))
            column.hasDefault = true;
        else if (line.startsWith('    extraDef: '))
            column.autoIncrement = line.slice('    extraDef: '.length).includes('auto_increment');
    }

    #parsePrimaryKeyColumns(lines: string[]): string[] {
        let isPrimaryKey = false;
        let inColumns = false;
        const primaryKeyColumns: string[] = [];

        for (const line of lines) {
            if (line.startsWith('  - name: ')) {
                if (isPrimaryKey && primaryKeyColumns.length > 0)
                    return primaryKeyColumns;

                isPrimaryKey = false;
                inColumns = false;
            } else if (line.startsWith('    type: ')) {
                isPrimaryKey = line.slice('    type: '.length).trim() === 'PRIMARY KEY';
            } else if (isPrimaryKey && line === '    columns:') {
                inColumns = true;
            } else if (isPrimaryKey && inColumns) {
                if (line.startsWith('    - '))
                    primaryKeyColumns.push(line.slice('    - '.length).trim());
                else
                    inColumns = false;
            }
        }

        return isPrimaryKey ? primaryKeyColumns : [];
    }

    #parseDefinition(
        lines: string[],
        startIndex: number,
    ): { definition: string; nextIndex: number } {
        const ddlLines: string[] = [];
        let index = startIndex;

        while (index < lines.length) {
            const line = lines[index];
            if (line.startsWith('    '))
                ddlLines.push(line.slice(4));
            else if (line === '')
                ddlLines.push('');
            else
                break;

            index++;
        }

        return {
            definition: ddlLines.join('\n').trimEnd(),
            nextIndex: index,
        };
    }
}
