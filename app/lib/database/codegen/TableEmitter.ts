// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { ColumnSchema, TableSchema } from './SchemaParser.ts';

/**
 * Built-in `ts-sql-query` column types supported by `Table.column(...)`.
 */
export type BuiltInColumnType =
    | 'boolean'
    | 'int'
    | 'bigint'
    | 'double'
    | 'string'
    | 'uuid'
    | 'plainDate'
    | 'plainTime'
    | 'plainDateTime'
    | 'instant'
    | 'localDate'
    | 'localTime'
    | 'localDateTime';

/**
 * Custom `ts-sql-query` column types that accept a `typeName` and optional `TypeAdapter`.
 */
type CustomColumnType =
    | 'custom'
    | 'customComparable'
    | 'customInt'
    | 'customDouble'
    | 'customUuid'
    | 'customLocalDate'
    | 'customLocalTime'
    | 'customLocalDateTime';

/**
 * Reference to a `TypeAdapter` instance exported from another module.
 */
interface TypeAdapterReference {
    importPath: string;
    name: string;
}

/**
 * Mapping configuration for a custom `TypeAdapter`-backed column type.
 */
export interface TypeAdapterMapping {
    type: CustomColumnType;
    typeName: string;
    valueType: string;
    adapter: TypeAdapterReference;
}

export interface CustomTypeReference {
    importPath: string;
    name: string;
}

/**
 * Rule matching a SQL column type to a built-in type, a custom data type class, or a custom
 * `TypeAdapter` mapping.
 */
export interface TypeRule {
    pattern: RegExp;
    mapping: { type: BuiltInColumnType } | { customType: CustomTypeReference } | TypeAdapterMapping;
}

/**
 * Configuration for an encrypted binary column backed by `ColumnCrypto`.
 */
export interface EncryptedColumnConfig {
    table: string;
    column: string;
    keysEnv: string;
    anonymizedLabel?: string;
}

/**
 * Generated TypeScript file output for a single database table.
 */
export interface EmittedTable {
    filename: string;
    content: string;
}

interface EnumDefinition {
    constName: string;
    typeConstName: string;
    typeName: string;
    values: string[];
}

interface EncryptedAdapterDefinition {
    constName: string;
    table: string;
    column: string;
    keysEnv: string;
    typeName: string;
    anonymizedLabel?: string;
}

interface ResolvedColumn {
    propertyName: string;
    method: string;
    genericType?: string;
    args: string[];
}

/**
 * Pattern matching binary SQL column types capable of storing encrypted envelopes.
 */
const kBinaryColumnTypePattern = /^((tiny|medium|long)?blob|varbinary\(\d+\))$/i;

/**
 * Emits a TypeScript `ts-sql-query` `Table` class file from a parsed `TableSchema`.
 */
export class TableEmitter {
    #connectionImportPath: string;
    #typeRules: readonly TypeRule[];
    #encryptedColumns: Map<string, EncryptedColumnConfig>;

    constructor(
        connectionImportPath: string,
        typeRules: readonly TypeRule[] = [],
        encryptedColumns: readonly EncryptedColumnConfig[] = [],
    ) {
        this.#connectionImportPath = connectionImportPath;
        this.#typeRules = typeRules;
        this.#encryptedColumns = new Map(
            encryptedColumns.map(config => [ `${config.table}.${config.column}`, config ]));
    }

    /**
     * Generates the TypeScript filename and source content for the given `table`.
     */
    emit(table: TableSchema): EmittedTable {
        const baseName = this.#toPascalCase(table.name);
        const className = `${baseName}Table`;
        const instanceName = `t${baseName}`;
        const primaryKeys = new Set(table.primaryKeyColumns);

        const usedAdapters = new Map<string, string>();
        const enums: EnumDefinition[] = [];
        const encryptedAdapters: EncryptedAdapterDefinition[] = [];
        const resolvedColumns = table.columns.map(column =>
            this.#resolveColumn(
                table.name,
                baseName,
                column,
                primaryKeys.has(column.name),
                usedAdapters,
                enums,
                encryptedAdapters,
            ));

        const sections: string[] = [
            this.#emitHeader().join('\n'),
            this.#emitImports(usedAdapters, enums.length > 0).join('\n'),
            ...enums.map(enumDef => this.#emitEnum(enumDef).join('\n')),
            ...encryptedAdapters.map(
                adapterDef => this.#emitEncryptedAdapter(adapterDef).join('\n')),
            this.#emitTableClass(className, table.name, resolvedColumns).join('\n'),
            `export const ${instanceName} = new ${className}();`,
        ];

        return {
            filename: `${className}.ts`,
            content: `${sections.join('\n\n')}\n`,
        };
    }

    #resolveColumn(
        tableName: string,
        tableBaseName: string,
        column: ColumnSchema,
        isPrimaryKey: boolean,
        usedAdapters: Map<string, string>,
        enums: EnumDefinition[],
        encryptedAdapters: EncryptedAdapterDefinition[],
    ): ResolvedColumn {
        const method = this.#selectMethod(column, isPrimaryKey);
        const resolvedType = this.#resolveColumnType(
            tableName, tableBaseName, column, usedAdapters, enums, encryptedAdapters);

        return {
            propertyName: this.#toCamelCase(column.name),
            method,
            genericType: resolvedType.genericType,
            args: [ `'${column.name}'`, ...resolvedType.args ],
        };
    }

    #selectMethod(column: ColumnSchema, isPrimaryKey: boolean): string {
        if (isPrimaryKey)
            return column.autoIncrement ? 'autogeneratedPrimaryKey' : 'primaryKey';

        if (column.nullable)
            return column.hasDefault ? 'optionalColumnWithDefaultValue' : 'optionalColumn';

        return column.hasDefault ? 'columnWithDefaultValue' : 'column';
    }

    #resolveColumnType(
        tableName: string,
        tableBaseName: string,
        column: ColumnSchema,
        usedAdapters: Map<string, string>,
        enums: EnumDefinition[],
        encryptedAdapters: EncryptedAdapterDefinition[],
    ): { genericType?: string; args: string[] } {
        const encrypted = this.#encryptedColumns.get(`${tableName}.${column.name}`);
        if (encrypted) {
            if (!kBinaryColumnTypePattern.test(column.type)) {
                throw new Error(
                    `Encrypted column "${tableName}.${column.name}" must use a binary SQL type ` +
                    `(got "${column.type}").`);
            }

            const columnPascal = this.#toPascalCase(column.name);
            const constName = `k${columnPascal}Adapter`;
            const typeName = `Encrypted${tableBaseName}${columnPascal}`;

            usedAdapters.set('createEncryptedColumnAdapter', '../ColumnCrypto');
            encryptedAdapters.push({
                constName,
                table: encrypted.table,
                column: encrypted.column,
                keysEnv: encrypted.keysEnv,
                typeName,
                anonymizedLabel: encrypted.anonymizedLabel,
            });

            return {
                genericType: 'string',
                args: [ "'custom'", `'${typeName}'`, constName ],
            };
        }

        for (const rule of this.#typeRules) {
            if (!rule.pattern.test(column.type))
                continue;

            if ('customType' in rule.mapping) {
                usedAdapters.set(rule.mapping.customType.name, rule.mapping.customType.importPath);
                return { args: [ rule.mapping.customType.name ] };
            }

            if ('adapter' in rule.mapping) {
                usedAdapters.set(rule.mapping.adapter.name, rule.mapping.adapter.importPath);
                return {
                    genericType: rule.mapping.valueType,
                    args: [
                        `'${rule.mapping.type}'`,
                        `'${rule.mapping.typeName}'`,
                        rule.mapping.adapter.name,
                    ],
                };
            }

            return { args: [ `'${rule.mapping.type}'` ] };
        }

        const enumValues = this.#parseEnumValues(column.type);
        if (enumValues) {
            const typeName = this.#toPascalCase(column.name);
            const typeConstName = `k${typeName}Type`;
            enums.push({ constName: `k${typeName}`, typeConstName, typeName, values: enumValues });
            return {
                args: [ typeConstName ],
            };
        }

        return { args: [ `'${this.#resolveScalarType(column)}'` ] };
    }

    #resolveScalarType(column: ColumnSchema): BuiltInColumnType {
        if (/^(tiny|small|medium)?int(\(\d+\))?(\s+unsigned)?$/i.test(column.type))
            return 'int';
        if (/^bigint(\(\d+\))?(\s+unsigned)?$/i.test(column.type))
            return 'bigint';
        if (/^(double|float|decimal)(\([^)]+\))?(\s+unsigned)?$/i.test(column.type))
            return 'double';
        if (/^(var)?char\(\d+\)|^(tiny|medium|long)?text$/i.test(column.type))
            return 'string';

        throw new Error(`Unsupported SQL column type "${column.type}" for column "${column.name}".`);
    }

    #parseEnumValues(sqlType: string): string[] | undefined {
        const match = sqlType.match(/^enum\((.+)\)$/i);
        if (!match)
            return undefined;

        const values: string[] = [];
        for (const item of match[1].matchAll(/'((?:[^']|'')*)'/g))
            values.push(item[1].replaceAll("''", "'"));

        return values.length > 0 ? values : undefined;
    }

    #emitHeader(): string[] {
        const year = new Date().getFullYear();
        return [
            `// Copyright ${year} Peter Beverloo & AnimeCon. All rights reserved.`,
            '// Use of this source code is governed by a MIT license that can be found in the LICENSE file.',
            '//',
            '// DO NOT EDIT:',
            '//',
            '// This file has been auto-generated from a database schema. Any changes will be overwritten.',
            '// See scripts/ts-sql.build.mjs for more details.',
            '//',
        ];
    }

    #emitImports(usedAdapters: Map<string, string>, hasEnums: boolean): string[] {
        const lines: string[] = [];
        if (hasEnums)
            lines.push("import { EnumType } from 'ts-sql-query';");

        lines.push(
            "import { Table } from 'ts-sql-query/Table';",
            '',
            `import type { DBConnection } from '${this.#connectionImportPath}';`,
        );

        const sortedAdapters =
            [ ...usedAdapters.entries() ].sort(([ a ], [ b ]) => a.localeCompare(b));
        for (const [ name, importPath ] of sortedAdapters)
            lines.push(`import { ${name} } from '${importPath}';`);

        return lines;
    }

    #emitEnum(enumDef: EnumDefinition): string[] {
        const lines = [ `export const ${enumDef.constName} = {` ];
        for (const value of enumDef.values) {
            const key = this.#formatPropertyKey(value);
            const escaped = value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
            lines.push(`    ${key}: '${escaped}',`);
        }

        lines.push('} as const;');
        lines.push('');
        lines.push(
            `const ${enumDef.typeConstName} = ` +
            `EnumType.of('${enumDef.typeName}', Object.values(${enumDef.constName}));`);
        lines.push('');
        lines.push(`export type ${enumDef.typeName} = keyof typeof ${enumDef.constName};`);
        return lines;
    }

    #emitEncryptedAdapter(adapterDef: EncryptedAdapterDefinition): string[] {
        const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
        const lines = [
            `const ${adapterDef.constName} = createEncryptedColumnAdapter({`,
            `    table: '${escape(adapterDef.table)}',`,
            `    column: '${escape(adapterDef.column)}',`,
            `    keysEnv: '${escape(adapterDef.keysEnv)}',`,
            `    typeName: '${escape(adapterDef.typeName)}',`,
        ];

        if (adapterDef.anonymizedLabel !== undefined)
            lines.push(`    anonymizedLabel: '${escape(adapterDef.anonymizedLabel)}',`);

        lines.push('});');
        return lines;
    }

    #emitTableClass(
        className: string,
        tableName: string,
        columns: ResolvedColumn[],
    ): string[] {
        const lines = [ `export class ${className} extends Table<DBConnection, '${className}'> {` ];
        for (const col of columns) {
            const generic = col.genericType ? `<${col.genericType}>` : '';
            const args = col.args.join(', ');
            lines.push(`    ${col.propertyName} = this.${col.method}${generic}(${args});`);
        }

        lines.push('');
        lines.push('    constructor() {');
        lines.push(`        super('${tableName}');`);
        lines.push('    }');
        lines.push('}');
        return lines;
    }

    #toPascalCase(value: string): string {
        return value
            .split('_')
            .map(part => (part ? part[0].toUpperCase() + part.slice(1) : ''))
            .join('');
    }

    #toCamelCase(value: string): string {
        const pascal = this.#toPascalCase(value);
        return pascal ? pascal[0].toLowerCase() + pascal.slice(1) : '';
    }

    #formatPropertyKey(value: string): string {
        if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value))
            return value;

        const escaped = value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
        return `'${escaped}'`;
    }
}
