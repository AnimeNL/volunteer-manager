// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// One-off migration script to convert `users_events_preferences_refunds` columns
// (`refund_ticket_number`, `refund_account_iban`, `refund_account_name`) from plaintext TEXT to
// AES-256-GCM-SIV encrypted VARBINARY columns backed by `APP_ENCRYPTED_COLUMN_KEYS_REFUNDS`.
//
// Usage:
//   node scripts/migrations/encrypt-refunds-columns.mjs [--env .env.production]

import { createConnection } from 'mariadb';
import { readFile } from 'node:fs/promises';

import { createEncryptedColumnAdapter } from '../../app/lib/database/ColumnCrypto.ts';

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

const kNoopNext = {
    transformValueFromDB: value => value,
    transformValueToDB: value => value,
    transformPlaceholder: () => '',
};

const envArgIndex = process.argv.indexOf('--env');
const envPath = envArgIndex !== -1 ? process.argv[envArgIndex + 1] : './.env.production';
await loadEnvFile(envPath);

const kTicketType = 'EncryptedUsersEventsPreferencesRefundsRefundTicketNumber';
const kIbanType = 'EncryptedUsersEventsPreferencesRefundsRefundAccountIban';
const kNameType = 'EncryptedUsersEventsPreferencesRefundsRefundAccountName';

const ticketAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_ticket_number',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: kTicketType,
});

const ibanAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_iban',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: kIbanType,
    anonymizedLabel: '(anonymized)',
});

const nameAdapter = createEncryptedColumnAdapter({
    table: 'users_events_preferences_refunds',
    column: 'refund_account_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_REFUNDS',
    typeName: kNameType,
    anonymizedLabel: '(anonymized)',
});

const connection = await createConnection({
    host: process.env.APP_DATABASE_SERVER,
    port: parseInt(process.env.APP_DATABASE_PORT ?? '3306', 10),
    user: process.env.APP_DATABASE_USERNAME,
    password: process.env.APP_DATABASE_PASSWORD,
    database: process.env.APP_DATABASE_NAME,
    dateStrings: true,
    timezone: 'Z',
});

try {
    const columns = await connection.query(
        'SHOW COLUMNS FROM `users_events_preferences_refunds` WHERE Field IN (?, ?, ?)',
        [ 'refund_ticket_number', 'refund_account_iban', 'refund_account_name' ]);

    const alreadyBinary = columns.every(col => /^varbinary/i.test(col.Type));
    if (alreadyBinary) {
        console.log('users_events_preferences_refunds columns are already VARBINARY; skipping.');
        process.exit(0);
    }

    // 1. Add temporary VARBINARY columns so plaintext columns remain intact on error.
    await connection.query(`
        ALTER TABLE \`users_events_preferences_refunds\`
            ADD COLUMN \`refund_ticket_number_enc\` varbinary(256) DEFAULT NULL
                AFTER \`refund_ticket_number\`,
            ADD COLUMN \`refund_account_iban_enc\` varbinary(256) DEFAULT NULL
                AFTER \`refund_account_iban\`,
            ADD COLUMN \`refund_account_name_enc\` varbinary(512) DEFAULT NULL
                AFTER \`refund_account_name\`
    `);

    // 2. Read all rows and backfill encrypted envelopes inside a transaction.
    const rows = await connection.query(`
        SELECT \`user_id\`, \`event_id\`, \`preference_version\`,
               \`refund_ticket_number\`, \`refund_account_iban\`, \`refund_account_name\`
        FROM \`users_events_preferences_refunds\`
    `);

    await connection.beginTransaction();
    for (const row of rows) {
        const encryptedTicket = row.refund_ticket_number !== null
            ? ticketAdapter.transformValueToDB(
                String(row.refund_ticket_number), kTicketType, kNoopNext)
            : null;
        const encryptedIban = ibanAdapter.transformValueToDB(
            String(row.refund_account_iban), kIbanType, kNoopNext);
        const encryptedName = nameAdapter.transformValueToDB(
            String(row.refund_account_name), kNameType, kNoopNext);

        await connection.query(
            `UPDATE \`users_events_preferences_refunds\`
             SET \`refund_ticket_number_enc\` = ?,
                 \`refund_account_iban_enc\` = ?,
                 \`refund_account_name_enc\` = ?
             WHERE \`user_id\` = ?
               AND \`event_id\` = ?
               AND \`preference_version\` = ?`,
            [
                encryptedTicket,
                encryptedIban,
                encryptedName,
                row.user_id,
                row.event_id,
                row.preference_version,
            ]);
    }
    await connection.commit();

    // 3. Swap encrypted columns into place and drop the plaintext TEXT columns.
    await connection.query(`
        ALTER TABLE \`users_events_preferences_refunds\`
            DROP COLUMN \`refund_ticket_number\`,
            DROP COLUMN \`refund_account_iban\`,
            DROP COLUMN \`refund_account_name\`,
            CHANGE COLUMN \`refund_ticket_number_enc\` \`refund_ticket_number\`
                varbinary(256) DEFAULT NULL,
            CHANGE COLUMN \`refund_account_iban_enc\` \`refund_account_iban\`
                varbinary(256) NOT NULL,
            CHANGE COLUMN \`refund_account_name_enc\` \`refund_account_name\`
                varbinary(512) NOT NULL
    `);

    console.log(`Encrypted ${rows.length} users_events_preferences_refunds rows successfully.`);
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
