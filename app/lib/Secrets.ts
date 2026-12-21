// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import 'server-only';

import db, { tSecrets } from '@lib/database';

/**
 * Secrets stored encrypted at rest in the `secrets` table. Values are never cached in memory and
 * are always read directly from the database.
 */
type Secrets = {
    // Artificial Intelligence
    'ai-setting-gemini-api-key': string;

    // Integrations
    'integration-animecon-client-secret': string;
    'integration-animecon-password': string;
    'integration-google-apikey': string;
    'integration-google-credentials': string;
    'integration-twilio-account-auth-token': string;
    'integration-weeztix-access-token': string;
    'integration-weeztix-client-secret': string;
    'integration-weeztix-refresh-token': string;
    'integration-ytp-ticketing-api-key': string;
    'integration-ytp-visitor-api-key': string;
};

/**
 * Reads the secret with the given `secret` name, or `undefined` when it is not stored. Always
 * queries the database directly without caching.
 */
export async function readSecret<T extends keyof Secrets>(secret: T): Promise<string | undefined> {
    return (await readSecrets([ secret ]))[secret];
}

/**
 * Reads all secrets whose names are listed in `secrets`. Always queries the database directly
 * without caching.
 */
export async function readSecrets<T extends keyof Secrets>(secrets: T[])
    : Promise<{ [k in T]: string | undefined }>
{
    const result = {} as { [k in T]: string | undefined };
    for (const secret of secrets)
        result[secret] = undefined;

    if (!secrets.length)
        return result;

    const storedValues = await db.selectFrom(tSecrets)
        .where(tSecrets.secretName.in(secrets))
        .select({
            name: tSecrets.secretName,
            value: tSecrets.secretValue,
        })
        .executeSelectMany();

    for (const { name, value } of storedValues)
        result[name as T] = value;

    return result;
}

/**
 * Writes the secret with the given `secret` name to the database, or deletes it when `value` is
 * `undefined`.
 */
export async function writeSecret<T extends keyof Secrets>(
    secret: T, value?: string): Promise<void>
{
    await writeSecrets({ [secret]: value } as { [k in T]?: string });
}

/**
 * Writes the given `secrets` to the database in a single transaction. Entries with `undefined`
 * values are deleted; entries with string values are inserted or updated.
 */
export async function writeSecrets<T extends keyof Secrets>(
    secrets: { [k in T]?: string }): Promise<void>
{
    await db.transaction(async tx => {
        const keysToDelete: T[] = [];
        const rowsToUpsert: {
            secretName: string;
            secretValue: string;
            secretUpdated: ReturnType<typeof tx.currentZonedDateTime>;
        }[] = [];

        for (const [ name, value ] of Object.entries(secrets)) {
            if (typeof value !== 'string') {
                keysToDelete.push(name as T);
            } else {
                rowsToUpsert.push({
                    secretName: name,
                    secretValue: value,
                    secretUpdated: tx.currentZonedDateTime(),
                });
            }
        }

        if (keysToDelete.length) {
            await tx.deleteFrom(tSecrets)
                .where(tSecrets.secretName.in(keysToDelete))
                .executeDelete();
        }

        if (rowsToUpsert.length) {
            const tSecretsForInsert = tSecrets.valuesForInsert();

            await tx.insertInto(tSecrets)
                .values(rowsToUpsert)
                .onConflictDoUpdateSet({
                    secretValue: tSecretsForInsert.secretValue,
                    secretUpdated: tSecretsForInsert.secretUpdated,
                })
                .executeInsert();
        }
    });
}
