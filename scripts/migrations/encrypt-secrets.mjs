// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.
//
// One-off migration script to:
//   1. Create the `secrets` table if it does not exist.
//   2. Move the 11 secret entries from `settings` into `secrets` (encrypted under
//      `APP_ENCRYPTED_COLUMN_KEYS_SECRETS`) and delete them from `settings`.
//   3. Convert `email_accounts.email_account_smtp_password` from plaintext TEXT to encrypted
//      VARBINARY(512) under `APP_ENCRYPTED_COLUMN_KEYS_SECRETS`.
//
// Usage:
//   node scripts/migrations/encrypt-secrets.mjs [--env .env.production]

import { createConnection } from 'mariadb';
import { readFile } from 'node:fs/promises';

import { createEncryptedColumnAdapter } from '../../app/lib/database/ColumnCrypto.ts';

/**
 * Secret keys to migrate out of `settings` (JSON-encoded strings) into `secrets` (encrypted BLOB).
 */
const kSecretKeys = [
    'ai-setting-gemini-api-key',
    'integration-animecon-client-secret',
    'integration-animecon-password',
    'integration-google-apikey',
    'integration-google-credentials',
    'integration-twilio-account-auth-token',
    'integration-weeztix-access-token',
    'integration-weeztix-client-secret',
    'integration-weeztix-refresh-token',
    'integration-ytp-ticketing-api-key',
    'integration-ytp-visitor-api-key',
];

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

const kSecretType = 'EncryptedSecretsSecretValue';
const kSmtpType = 'EncryptedEmailAccountsEmailAccountSmtpPassword';

const secretAdapter = createEncryptedColumnAdapter({
    table: 'secrets',
    column: 'secret_value',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_SECRETS',
    typeName: kSecretType,
});

const smtpAdapter = createEncryptedColumnAdapter({
    table: 'email_accounts',
    column: 'email_account_smtp_password',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_SECRETS',
    typeName: kSmtpType,
});

const connection = await createConnection({
    host: process.env.APP_DATABASE_SERVER,
    port: parseInt(process.env.APP_DATABASE_PORT ?? '3306', 10),
    user: process.env.APP_DATABASE_USERNAME,
    password: process.env.APP_DATABASE_PASSWORD,
    database: process.env.APP_DATABASE_NAME,
    timezone: 'Z',
});

try {
    // 1. Create the `secrets` table if it does not exist yet.
    await connection.query(`
        CREATE TABLE IF NOT EXISTS \`secrets\` (
            \`secret_name\` varchar(64) NOT NULL,
            \`secret_value\` blob NOT NULL,
            \`secret_updated\` datetime NOT NULL,
            PRIMARY KEY (\`secret_name\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 2. Move the 11 secret keys from `settings` into `secrets` inside a transaction.
    const placeholders = kSecretKeys.map(() => '?').join(', ');
    const settingRows = await connection.query(
        `SELECT \`setting_name\`, \`setting_value\`
         FROM \`settings\`
         WHERE \`setting_name\` IN (${placeholders})`,
        kSecretKeys);

    if (settingRows.length > 0) {
        await connection.beginTransaction();
        for (const row of settingRows) {
            const plaintext = String(JSON.parse(row.setting_value));
            const encrypted = secretAdapter.transformValueToDB(plaintext, kSecretType, kNoopNext);

            await connection.query(
                `INSERT INTO \`secrets\` (\`secret_name\`, \`secret_value\`, \`secret_updated\`)
                 VALUES (?, ?, CURRENT_TIMESTAMP())
                 ON DUPLICATE KEY UPDATE
                     \`secret_value\` = VALUES(\`secret_value\`),
                     \`secret_updated\` = VALUES(\`secret_updated\`)`,
                [ row.setting_name, encrypted ]);
        }

        await connection.query(
            `DELETE FROM \`settings\` WHERE \`setting_name\` IN (${placeholders})`,
            kSecretKeys);
        await connection.commit();
        console.log(`Migrated ${settingRows.length} secret(s) from settings to secrets.`);
    } else {
        console.log('No secret keys found in settings; skipping secrets backfill.');
    }

    // 3. Encrypt `email_accounts.email_account_smtp_password` if it is not yet VARBINARY.
    const smtpColumns = await connection.query(
        'SHOW COLUMNS FROM `email_accounts` WHERE Field = ?',
        [ 'email_account_smtp_password' ]);

    if (smtpColumns.length > 0 && /^varbinary/i.test(smtpColumns[0].Type)) {
        console.log('email_accounts.email_account_smtp_password is already VARBINARY; skipping.');
    } else {
        await connection.query(`
            ALTER TABLE \`email_accounts\`
                ADD COLUMN \`email_account_smtp_password_enc\` varbinary(512) DEFAULT NULL
                    AFTER \`email_account_smtp_password\`
        `);

        const emailRows = await connection.query(
            'SELECT `email_account_id`, `email_account_smtp_password` FROM `email_accounts`');

        await connection.beginTransaction();
        for (const row of emailRows) {
            const encrypted = smtpAdapter.transformValueToDB(
                String(row.email_account_smtp_password), kSmtpType, kNoopNext);

            await connection.query(
                `UPDATE \`email_accounts\`
                 SET \`email_account_smtp_password_enc\` = ?
                 WHERE \`email_account_id\` = ?`,
                [ encrypted, row.email_account_id ]);
        }
        await connection.commit();

        await connection.query(`
            ALTER TABLE \`email_accounts\`
                DROP COLUMN \`email_account_smtp_password\`,
                CHANGE COLUMN \`email_account_smtp_password_enc\` \`email_account_smtp_password\`
                    varbinary(512) NOT NULL
        `);

        console.log(`Encrypted ${emailRows.length} email_accounts SMTP password(s).`);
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
