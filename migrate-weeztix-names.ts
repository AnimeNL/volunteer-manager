// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type Connection, createConnection } from 'mariadb';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { type WeeztixEncryptedTable, decryptWeeztixName, encryptWeeztixName }
    from './app/lib/tickets/backends/WeeztixCrypto.ts';

/**
 * Number of rows updated per database transaction.
 */
const kBatchSize = 500;

/**
 * Target Weeztix tables and columns to alter and encrypt.
 */
const kTargets: readonly {
    table: string;
    column: string;
    cryptoTable: WeeztixEncryptedTable;
}[] = [
    { table: 'weeztix_orders', column: 'weeztix_order_name', cryptoTable: 'orders' },
    { table: 'weeztix_tickets', column: 'weeztix_ticket_name', cryptoTable: 'tickets' },
    { table: 'weeztix_purchases', column: 'weeztix_purchase_name', cryptoTable: 'purchases' },
];

/**
 * Loads `KEY=VALUE` pairs from `envPath` into `process.env` without overriding existing values.
 */
async function loadEnvFile(envPath: string): Promise<void> {
    const content = await readFile(envPath, { encoding: 'utf8' });
    for (const rawLine of content.split(/\r?\n/g)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#'))
            continue;

        const eqIndex = line.indexOf('=');
        if (eqIndex <= 0)
            continue;

        const key = line.slice(0, eqIndex).trim();
        const rawValue = line.slice(eqIndex + 1).trim();
        const value = rawValue.replace(/^"(.*)"$/, '$1');

        if (!Object.hasOwn(process.env, key))
            process.env[key] = value;
    }
}

/**
 * Returns whether `raw` is already a valid encrypted payload (or `0x00` sentinel) for `guid`.
 */
function isAlreadyEncrypted(
    cryptoTable: WeeztixEncryptedTable,
    guid: string,
    raw: Uint8Array,
): boolean {
    try {
        decryptWeeztixName(cryptoTable, guid, raw);
        return true;
    } catch {
        return false;
    }
}

/**
 * Converts a database column value into raw bytes.
 */
function toBytes(value: unknown): Uint8Array {
    if (value instanceof Uint8Array)
        return value;

    return Buffer.from(String(value), 'utf8');
}

/**
 * Migrates a single target table/column to `VARBINARY(512)` and encrypts any plaintext rows.
 */
async function migrateTarget(
    connection: Connection,
    target: (typeof kTargets)[number],
    dryRun: boolean,
): Promise<void> {
    const { table, column, cryptoTable } = target;

    const columnInfo = await connection.query<{ DATA_TYPE: string }[]>(
        'SELECT DATA_TYPE FROM information_schema.COLUMNS ' +
        'WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
        [ table, column ]);

    const dataType = columnInfo[0]?.DATA_TYPE?.toLowerCase();
    if (!dataType)
        throw new Error(`Column ${table}.${column} was not found in the database.`);

    if (dataType !== 'varbinary') {
        console.log(
            `[${table}] ${dryRun ? 'Would alter' : 'Altering'} ${column} (${dataType}) ` +
            'to VARBINARY(512) DEFAULT NULL...');

        if (!dryRun) {
            await connection.query(
                `ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` VARBINARY(512) DEFAULT NULL`);
        }
    }

    const rows = await connection.query<Record<string, unknown>[]>(
        `SELECT weeztix_guid, \`${column}\` FROM \`${table}\` WHERE \`${column}\` IS NOT NULL`);

    const toUpdate: { guid: string; encrypted: Uint8Array<ArrayBuffer> | null }[] = [];
    let alreadyEncrypted = 0;

    for (const row of rows) {
        const guid = String(row.weeztix_guid);
        const rawBytes = toBytes(row[column]);

        if (isAlreadyEncrypted(cryptoTable, guid, rawBytes)) {
            alreadyEncrypted++;
            continue;
        }

        const plaintext = Buffer.from(rawBytes).toString('utf8');
        toUpdate.push({
            guid,
            encrypted: encryptWeeztixName(cryptoTable, guid, plaintext),
        });
    }

    if (!dryRun && toUpdate.length > 0) {
        for (let offset = 0; offset < toUpdate.length; offset += kBatchSize) {
            const batch = toUpdate.slice(offset, offset + kBatchSize);
            await connection.beginTransaction();
            try {
                for (const item of batch) {
                    await connection.query(
                        `UPDATE \`${table}\` SET \`${column}\` = ? WHERE weeztix_guid = ?`,
                        [ item.encrypted, item.guid ]);
                }
                await connection.commit();
            } catch (error) {
                await connection.rollback();
                throw error;
            }
        }
    }

    const action = dryRun ? 'would encrypt' : 'encrypted';
    console.log(
        `[${table}] ${toUpdate.length} ${action}, ${alreadyEncrypted} already encrypted.`);
}

async function main(): Promise<void> {
    const { values } = parseArgs({
        options: {
            env: { type: 'string', default: '.env.development' },
            'dry-run': { type: 'boolean', default: false },
            help: { type: 'boolean', default: false },
        },
    });

    if (values.help) {
        console.log('Usage: node migrate-weeztix-names.ts [--env <path>] [--dry-run]');
        console.log('Alters Weeztix name columns to VARBINARY(512) and encrypts existing rows.');
        return;
    }

    await loadEnvFile(values.env);

    // Fail fast if APP_WEEZTIX_ENCRYPTION_KEYS is missing or invalid before touching the DB.
    const probeGuid = '00000000-0000-0000-0000-000000000000';
    if (decryptWeeztixName('orders', probeGuid, encryptWeeztixName('orders', probeGuid, 'probe')) !==
        'probe')
    {
        throw new Error('Weeztix encryption key sanity check failed.');
    }

    const connection = await createConnection({
        host: process.env.APP_DATABASE_SERVER,
        port: parseInt(process.env.APP_DATABASE_PORT ?? '3306', 10),
        user: process.env.APP_DATABASE_USERNAME,
        password: process.env.APP_DATABASE_PASSWORD,
        database: process.env.APP_DATABASE_NAME,
        charset: 'utf8mb4',
    });

    try {
        for (const target of kTargets)
            await migrateTarget(connection, target, values['dry-run']);
    } finally {
        await connection.end();
    }
}

await main();
