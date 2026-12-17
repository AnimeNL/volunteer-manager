// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// One-off migration script to convert `activities.activity_report_to_email` and
// `activities.activity_report_to_name` from plaintext TEXT to AES-256-GCM-SIV encrypted
// VARBINARY(512) columns backed by `APP_ENCRYPTED_COLUMN_KEYS_ANPLAN`.
//
// Usage:
//   node scripts/migrations/encrypt-anplan-columns.mjs [--env .env.production]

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

const emailAdapter = createEncryptedColumnAdapter({
    table: 'activities',
    column: 'activity_report_to_email',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_ANPLAN',
    typeName: 'EncryptedActivitiesActivityReportToEmail',
});

const nameAdapter = createEncryptedColumnAdapter({
    table: 'activities',
    column: 'activity_report_to_name',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_ANPLAN',
    typeName: 'EncryptedActivitiesActivityReportToName',
});

const connection = await createConnection({
    host: process.env.APP_DATABASE_SERVER,
    port: parseInt(process.env.APP_DATABASE_PORT ?? '3306', 10),
    user: process.env.APP_DATABASE_USERNAME,
    password: process.env.APP_DATABASE_PASSWORD,
    database: process.env.APP_DATABASE_NAME,
});

try {
    const columns = await connection.query(
        'SHOW COLUMNS FROM `activities` WHERE Field IN (?, ?)',
        [ 'activity_report_to_email', 'activity_report_to_name' ]);

    const alreadyBinary = columns.every(col => /^varbinary/i.test(col.Type));
    if (alreadyBinary) {
        console.log('activities.activity_report_to_{email,name} are already VARBINARY; skipping.');
        process.exit(0);
    }

    // 1. Add temporary VARBINARY(512) columns so the original plaintext columns stay intact on error.
    await connection.query(`
        ALTER TABLE \`activities\`
            ADD COLUMN \`activity_report_to_email_enc\` varbinary(512) DEFAULT NULL
                AFTER \`activity_report_to_email\`,
            ADD COLUMN \`activity_report_to_name_enc\` varbinary(512) DEFAULT NULL
                AFTER \`activity_report_to_name\`
    `);

    // 2. Read all non-null rows and backfill encrypted envelopes inside a transaction.
    const rows = await connection.query(`
        SELECT \`activity_id\`, \`activity_report_to_email\`, \`activity_report_to_name\`
        FROM \`activities\`
        WHERE \`activity_report_to_email\` IS NOT NULL
           OR \`activity_report_to_name\` IS NOT NULL
    `);

    await connection.beginTransaction();
    for (const row of rows) {
        const encryptedEmail = row.activity_report_to_email !== null
            ? emailAdapter.transformValueToDB(
                String(row.activity_report_to_email),
                'EncryptedActivitiesActivityReportToEmail',
                kNoopNext)
            : null;
        const encryptedName = row.activity_report_to_name !== null
            ? nameAdapter.transformValueToDB(
                String(row.activity_report_to_name),
                'EncryptedActivitiesActivityReportToName',
                kNoopNext)
            : null;

        await connection.query(
            `UPDATE \`activities\`
             SET \`activity_report_to_email_enc\` = ?,
                 \`activity_report_to_name_enc\` = ?
             WHERE \`activity_id\` = ?`,
            [ encryptedEmail, encryptedName, row.activity_id ]);
    }
    await connection.commit();

    // 3. Swap encrypted columns into place and drop the plaintext TEXT columns.
    await connection.query(`
        ALTER TABLE \`activities\`
            DROP COLUMN \`activity_report_to_email\`,
            DROP COLUMN \`activity_report_to_name\`,
            CHANGE COLUMN \`activity_report_to_email_enc\` \`activity_report_to_email\`
                varbinary(512) DEFAULT NULL,
            CHANGE COLUMN \`activity_report_to_name_enc\` \`activity_report_to_name\`
                varbinary(512) DEFAULT NULL
    `);

    console.log(`Encrypted ${rows.length} activities rows successfully.`);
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
