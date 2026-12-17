// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// One-off migration script to re-encrypt `weeztix_orders.weeztix_order_name`,
// `weeztix_purchases.weeztix_purchase_name`, and `weeztix_tickets.weeztix_ticket_name` from the
// legacy `WeeztixCrypto` format (`APP_WEEZTIX_ENCRYPTION_KEYS`) to the generic `ColumnCrypto`
// format (`APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX`).
//
// Safe to re-run: rows already encrypted under `ColumnCrypto` and `0x00` anonymized sentinels are
// skipped automatically.
//
// Usage:
//   node scripts/migrations/reencrypt-weeztix-columns.mjs [--env .env.production]

import crypto from 'node:crypto';
import { createConnection } from 'mariadb';
import { readFile } from 'node:fs/promises';

import { createEncryptedColumnAdapter } from '../../app/lib/database/ColumnCrypto.ts';

const kAlgorithm = 'aes-256-gcm-siv';
const kKeyLengthBytes = 32;
const kNonceLengthBytes = 12;
const kAuthTagLengthBytes = 16;
const kAnonymizedMarkerByte = 0x00;
const kLegacyHkdfSalt = Buffer.from('animecon-weeztix-name-v1', 'utf8');

/**
 * Loads KEY=VALUE pairs from `envPath` into `process.env` without overwriting existing values.
 */
async function loadEnvFile(envPath) {
    try {
        const contents = await readFile(envPath, 'utf8');
        for (const rawLine of contents.split(/\r?\n/g)) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#'))
                continue;

            const eqIndex = line.indexOf('=');
            if (eqIndex <= 0)
                continue;

            const key = line.slice(0, eqIndex).trim();
            const value = line.slice(eqIndex + 1).trim().replace(/^"|"$/g, '');
            if (!(key in process.env))
                process.env[key] = value;
        }
    } catch (error) {
        if (error?.code !== 'ENOENT')
            throw error;
    }
}

/**
 * Loads the legacy `APP_WEEZTIX_ENCRYPTION_KEYS` key ring for decrypting pre-migration rows.
 */
function loadLegacyKeyRing() {
    const raw = process.env.APP_WEEZTIX_ENCRYPTION_KEYS;
    if (!raw?.trim())
        throw new Error('APP_WEEZTIX_ENCRYPTION_KEYS must be set to decrypt legacy Weeztix rows.');

    const byVersion = new Map();
    for (const entry of raw.split(',').map(part => part.trim()).filter(Boolean)) {
        const colonIndex = entry.indexOf(':');
        if (colonIndex <= 0)
            throw new Error('Invalid APP_WEEZTIX_ENCRYPTION_KEYS entry.');

        const version = Number(entry.slice(0, colonIndex).trim());
        const secret = entry.slice(colonIndex + 1);
        const ikm = Buffer.from(secret, 'utf8');

        const encKey = Buffer.from(crypto.hkdfSync(
            'sha256', ikm, kLegacyHkdfSalt,
            Buffer.from(`animecon:weeztix-enc:v${version}`, 'utf8'),
            kKeyLengthBytes));
        const nonceKey = Buffer.from(crypto.hkdfSync(
            'sha256', ikm, kLegacyHkdfSalt,
            Buffer.from(`animecon:weeztix-nonce:v${version}`, 'utf8'),
            kKeyLengthBytes));

        byVersion.set(version, { encKey, nonceKey });
    }

    return byVersion;
}

/**
 * Decrypts a binary Weeztix name column value encrypted by the legacy `WeeztixCrypto` module.
 */
function decryptLegacyWeeztixName(keyRing, legacyTable, guid, raw) {
    if (raw.byteLength < 1 + kAuthTagLengthBytes)
        throw new Error(`Legacy Weeztix payload is truncated for ${legacyTable}:${guid}.`);

    const keyVersion = raw[0];
    const key = keyRing.get(keyVersion);
    if (!key)
        throw new Error(`Unknown legacy Weeztix encryption key version: ${keyVersion}.`);

    const ciphertext = raw.subarray(1, raw.byteLength - kAuthTagLengthBytes);
    const authTag = raw.subarray(raw.byteLength - kAuthTagLengthBytes);

    const nonce = crypto.createHmac('sha256', key.nonceKey)
        .update(`${legacyTable}:${guid}`, 'utf8')
        .digest()
        .subarray(0, kNonceLengthBytes);

    const tableBuf = Buffer.from(legacyTable, 'utf8');
    const guidBuf = Buffer.from(guid, 'utf8');
    const aad = Buffer.alloc(2 + tableBuf.length + 2 + guidBuf.length + 1);

    let offset = 0;
    aad.writeUInt16BE(tableBuf.length, offset);
    offset += 2;
    tableBuf.copy(aad, offset);
    offset += tableBuf.length;

    aad.writeUInt16BE(guidBuf.length, offset);
    offset += 2;
    guidBuf.copy(aad, offset);
    offset += guidBuf.length;

    aad.writeUInt8(keyVersion, offset);

    const decipher = crypto.createDecipheriv(kAlgorithm, key.encKey, nonce);
    decipher.setAuthTag(authTag);
    decipher.setAAD(aad);

    return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
    ]).toString('utf8');
}

const kNoopNext = {
    transformValueFromDB: value => value,
    transformValueToDB: value => value,
    transformPlaceholder: () => '',
};

const envArgIndex = process.argv.indexOf('--env');
const envPath = envArgIndex !== -1 ? process.argv[envArgIndex + 1] : './.env.production';
await loadEnvFile(envPath);

const legacyKeyRing = loadLegacyKeyRing();

const kTargets = [
    {
        table: 'weeztix_orders',
        column: 'weeztix_order_name',
        legacyTable: 'orders',
        typeName: 'EncryptedWeeztixOrdersWeeztixOrderName',
    },
    {
        table: 'weeztix_purchases',
        column: 'weeztix_purchase_name',
        legacyTable: 'purchases',
        typeName: 'EncryptedWeeztixPurchasesWeeztixPurchaseName',
    },
    {
        table: 'weeztix_tickets',
        column: 'weeztix_ticket_name',
        legacyTable: 'tickets',
        typeName: 'EncryptedWeeztixTicketsWeeztixTicketName',
    },
].map(target => ({
    ...target,
    adapter: createEncryptedColumnAdapter({
        table: target.table,
        column: target.column,
        keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_WEEZTIX',
        typeName: target.typeName,
        anonymizedLabel: '(anonymized)',
    }),
}));

const connection = await createConnection({
    host: process.env.APP_DATABASE_SERVER,
    port: parseInt(process.env.APP_DATABASE_PORT ?? '3306', 10),
    user: process.env.APP_DATABASE_USERNAME,
    password: process.env.APP_DATABASE_PASSWORD,
    database: process.env.APP_DATABASE_NAME,
    timezone: 'Z',
});

try {
    for (const target of kTargets) {
        const rows = await connection.query(
            `SELECT \`weeztix_guid\`, \`${target.column}\` AS \`raw_name\`
             FROM \`${target.table}\`
             WHERE \`${target.column}\` IS NOT NULL`);

        let reencrypted = 0;
        let skipped = 0;

        await connection.beginTransaction();
        for (const row of rows) {
            const raw = Buffer.isBuffer(row.raw_name) ? row.raw_name : Buffer.from(row.raw_name);
            if (raw.byteLength === 1 && raw[0] === kAnonymizedMarkerByte) {
                skipped++;
                continue;
            }

            // Skip rows that already decrypt under the new `ColumnCrypto` format.
            try {
                target.adapter.transformValueFromDB(raw, target.typeName, kNoopNext);
                skipped++;
                continue;
            } catch {
                // Expected for legacy `WeeztixCrypto` rows; proceed to re-encrypt.
            }

            const plaintext = decryptLegacyWeeztixName(
                legacyKeyRing, target.legacyTable, row.weeztix_guid, raw);
            const encrypted = target.adapter.transformValueToDB(
                plaintext, target.typeName, kNoopNext);

            await connection.query(
                `UPDATE \`${target.table}\`
                 SET \`${target.column}\` = ?
                 WHERE \`weeztix_guid\` = ?`,
                [ encrypted, row.weeztix_guid ]);
            reencrypted++;
        }
        await connection.commit();

        console.log(
            `${target.table}.${target.column}: re-encrypted ${reencrypted} row(s), ` +
            `skipped ${skipped} row(s).`);
    }
} catch (error) {
    try {
        await connection.rollback();
    } catch {
        // Ignore rollback errors if no transaction is active.
    }
    throw error;
} finally {
    await connection.end();
}
