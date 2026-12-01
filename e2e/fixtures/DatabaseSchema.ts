// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { Connection } from 'mariadb';
import { createConnection } from 'mariadb';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Default database name used for E2E tests. Must end in `_e2e` as a safety guard against
 * accidentally targeting a development or production database.
 */
const kDefaultE2eDatabaseName = 'anime_e2e';

const kRepoRoot = process.cwd();
const kSchemaFilePath = path.join(kRepoRoot, 'ts-sql.scheme.yaml');
const kMetaTableName = '_e2e_meta';
const kSchemaHashKey = 'schema_sha256';

export interface E2eDatabaseConfig {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
}

interface TableDefinition {
    name: string;
    ddl: string;
}

let envLoaded = false;

/**
 * Loads environment variables from `.env.e2e` (if present) and `.env.development` (if present)
 * without overwriting variables already set in `process.env`.
 */
function ensureEnvLoaded(): void {
    if (envLoaded)
        return;

    envLoaded = true;

    for (const filename of [ '.env.e2e', '.env.development' ]) {
        try {
            process.loadEnvFile(path.join(kRepoRoot, filename));
        } catch {
            // Optional file; continue with the next source.
        }
    }
}

/**
 * Resolves the MariaDB connection configuration for the E2E database and validates that the target
 * database name ends with `_e2e`.
 */
export function getE2eDatabaseConfig(): E2eDatabaseConfig {
    ensureEnvLoaded();

    const database = process.env.APP_E2E_DATABASE_NAME || kDefaultE2eDatabaseName;
    if (!database.endsWith('_e2e')) {
        throw new Error(
            `Refusing to manage E2E database "${database}": name must end with "_e2e".`);
    }

    const host = process.env.APP_DATABASE_SERVER;
    const port = Number.parseInt(process.env.APP_DATABASE_PORT || '3306', 10);
    const user = process.env.APP_DATABASE_USERNAME;
    const password = process.env.APP_DATABASE_PASSWORD;

    if (!host || !user || password === undefined) {
        throw new Error(
            'Missing database credentials (APP_DATABASE_SERVER, APP_DATABASE_USERNAME, ' +
            'APP_DATABASE_PASSWORD). Ensure .env.development or .env.e2e is configured.');
    }

    return { host, port, user, password, database };
}

/**
 * Parses all `CREATE TABLE` statements out of `ts-sql.scheme.yaml` along with a SHA-256 digest of
 * the schema file for cache validation.
 */
export async function loadSchemaDefinitions(): Promise<{
    hash: string;
    tables: TableDefinition[];
}> {
    const contents = await fs.readFile(kSchemaFilePath, 'utf8');
    const hash = crypto.createHash('sha256').update(contents).digest('hex');

    const lines = contents.split(/\r?\n/);
    const tables: TableDefinition[] = [];

    let currentTableName: string | undefined;

    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];

        const tableMatch = line.match(/^- name: ([a-zA-Z0-9_]+)$/);
        if (tableMatch) {
            currentTableName = tableMatch[1];
            continue;
        }

        if (line === '  def: |-' && currentTableName) {
            const ddlLines: string[] = [];
            while (index + 1 < lines.length && lines[index + 1].startsWith('    ')) {
                index++;
                ddlLines.push(lines[index].slice(4));
            }

            const ddl = ddlLines
                .join('\n')
                .replaceAll(' AUTO_INCREMENT=[Redacted by tbls]', '')
                .trim();
            if (ddl.startsWith('CREATE TABLE'))
                tables.push({ name: currentTableName, ddl });
        }
    }

    if (tables.length === 0)
        throw new Error(`Failed to extract any CREATE TABLE definitions from ${kSchemaFilePath}.`);

    return { hash, tables };
}

/**
 * Ensures the tables in the E2E database match `ts-sql.scheme.yaml`. Rebuilds tables only when the
 * schema file's SHA-256 hash changes, keeping repeated runs fast.
 */
async function ensureE2eDatabaseSchema(): Promise<{
    database: string;
    tableCount: number;
    rebuilt: boolean;
}> {
    const config = getE2eDatabaseConfig();
    const { hash, tables } = await loadSchemaDefinitions();

    const dbConnection: Connection = await createConnection({
        host: config.host,
        port: config.port,
        user: config.user,
        password: config.password,
        database: config.database,
        timezone: 'Z',
    });

    try {
        await dbConnection.query(
            `CREATE TABLE IF NOT EXISTS \`${kMetaTableName}\` (` +
            '`meta_key` VARCHAR(64) NOT NULL PRIMARY KEY, ' +
            '`meta_value` VARCHAR(255) NOT NULL' +
            ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');

        const existingHashRows: Array<{ meta_value: string }> = await dbConnection.query(
            `SELECT meta_value FROM \`${kMetaTableName}\` WHERE meta_key = ?`,
            [ kSchemaHashKey ]);

        if (existingHashRows[0]?.meta_value === hash)
            return { database: config.database, tableCount: tables.length, rebuilt: false };

        await dbConnection.query('SET FOREIGN_KEY_CHECKS = 0');
        try {
            const existingTables: Array<{ table_name: string }> = await dbConnection.query(
                'SELECT table_name AS table_name FROM information_schema.tables ' +
                'WHERE table_schema = ? AND table_type = "BASE TABLE"',
                [ config.database ]);

            for (const { table_name } of existingTables) {
                if (table_name === kMetaTableName)
                    continue;

                await dbConnection.query(`DROP TABLE IF EXISTS \`${table_name}\``);
            }

            for (const table of tables)
                await dbConnection.query(table.ddl);
        } finally {
            await dbConnection.query('SET FOREIGN_KEY_CHECKS = 1');
        }

        await dbConnection.query(
            `REPLACE INTO \`${kMetaTableName}\` (meta_key, meta_value) VALUES (?, ?)`,
            [ kSchemaHashKey, hash ]);

        return { database: config.database, tableCount: tables.length, rebuilt: true };
    } finally {
        await dbConnection.end();
    }
}

const kExpectedEntrySuffix = path.join('e2e', 'fixtures', 'DatabaseSchema.ts');
if (process.argv[1] && path.resolve(process.argv[1]).endsWith(kExpectedEntrySuffix)) {
    ensureE2eDatabaseSchema().then(result => {
        if (result.rebuilt)
            console.log(`[e2e] Rebuilt ${result.tableCount} tables in "${result.database}".`);
    }).catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}
