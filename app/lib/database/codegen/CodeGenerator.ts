// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import fs from 'node:fs/promises';
import path from 'node:path';

import { SchemaParser } from './SchemaParser.ts';
import {
    type BuiltInColumnType,
    type CustomTypeReference,
    type EncryptedColumnConfig,
    TableEmitter,
    type TypeAdapterMapping,
    type TypeRule,
} from './TableEmitter.ts';

/**
 * Coordinates reading a `tbls` YAML schema file, emitting TypeScript `Table` definitions, and
 * keeping the target output directory synchronized with the schema.
 */
export class CodeGenerator {
    #schemaPath: string;
    #outputDirPath: string;
    #connectionImportPath: string;
    #typeRules: TypeRule[] = [];
    #encryptedColumns: EncryptedColumnConfig[] = [];

    constructor(
        schemaPath: string,
        outputDirPath: string,
        connectionImportPath = '../Connection',
    ) {
        this.#schemaPath = schemaPath;
        this.#outputDirPath = outputDirPath;
        this.#connectionImportPath = connectionImportPath;
    }

    /**
     * Registers a SQL column type pattern to map directly to a built-in `ts-sql-query` type.
     */
    registerType(pattern: RegExp, type: BuiltInColumnType): void {
        this.#typeRules.push({ pattern, mapping: { type } });
    }

    /**
     * Registers a SQL column type pattern to map to a custom `ts-sql-query` data type class.
     */
    registerCustomType(pattern: RegExp, customType: CustomTypeReference): void {
        this.#typeRules.push({ pattern, mapping: { customType } });
    }

    /**
     * Registers a SQL column type pattern to map to a custom `TypeAdapter`-backed column type.
     */
    registerTypeAdapter(pattern: RegExp, mapping: TypeAdapterMapping): void {
        this.#typeRules.push({ pattern, mapping });
    }

    /**
     * Registers a binary database column to be transparently encrypted and decrypted at rest via
     * `ColumnCrypto`, using versioned keys from `keysEnv`.
     */
    registerEncryptedColumn(
        table: string,
        column: string,
        keysEnv: string,
        options?: { anonymizedLabel?: string },
    ): void {
        this.#encryptedColumns.push({
            table,
            column,
            keysEnv,
            anonymizedLabel: options?.anonymizedLabel,
        });
    }

    /**
     * Generates all table files from `#schemaPath` into `#outputDirPath` and removes stale
     * `*Table.ts` files for tables that no longer exist.
     */
    async generate(): Promise<{ written: string[]; removed: string[] }> {
        const schemaYaml = await fs.readFile(this.#schemaPath, 'utf8');
        const tables = new SchemaParser().parse(schemaYaml);
        const emitter = new TableEmitter(
            this.#connectionImportPath, this.#typeRules, this.#encryptedColumns);

        await fs.mkdir(this.#outputDirPath, { recursive: true });

        const expectedFiles = new Set<string>();
        const written: string[] = [];

        for (const table of tables) {
            const emitted = emitter.emit(table);
            expectedFiles.add(emitted.filename);

            const targetPath = path.join(this.#outputDirPath, emitted.filename);
            if (await this.#writeIfChanged(targetPath, emitted.content))
                written.push(emitted.filename);
        }

        const removed = await this.#removeStaleFiles(expectedFiles);
        return { written, removed };
    }

    async #writeIfChanged(targetPath: string, content: string): Promise<boolean> {
        try {
            const existing = await fs.readFile(targetPath, 'utf8');
            if (existing === content)
                return false;
        } catch {
            // File does not exist yet; proceed to write it.
        }

        await fs.writeFile(targetPath, content, 'utf8');
        return true;
    }

    async #removeStaleFiles(expectedFiles: Set<string>): Promise<string[]> {
        const entries = await fs.readdir(this.#outputDirPath);
        const removed: string[] = [];

        for (const entry of entries) {
            if (!entry.endsWith('Table.ts') || expectedFiles.has(entry))
                continue;

            await fs.unlink(path.join(this.#outputDirPath, entry));
            removed.push(entry);
        }

        return removed;
    }
}
