// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DefaultTypeAdapter, TypeAdapterValueFromDBContext,
    TypeAdapterValueToDBContext } from 'ts-sql-query';

import { createEncryptedColumnType } from '@lib/database/ColumnCrypto';
import { readSecret, readSecrets, writeSecret, writeSecrets } from './Secrets';
import { useMockConnection } from '@lib/database/ConnectionMock';

const kSecretType = createEncryptedColumnType({
    table: 'secrets',
    column: 'secret_value',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_SECRETS',
    typeName: 'EncryptedSecretsSecretValue',
});

const kNoopNext: DefaultTypeAdapter = {
    transformValueFromDB: value => value,
    transformValueToDB: value => value,
    transformPlaceholder: () => '',
    transformProjection: sql => sql,
};

function encryptSecret(value: string): Buffer {
    return kSecretType.transformValueToDB(
        value,
        { requestedType: { type: 'EncryptedSecretsSecretValue' } } as unknown as
            TypeAdapterValueToDBContext,
        kNoopNext) as Buffer;
}

describe('Secrets', () => {
    const mockConnection = useMockConnection();

    it('reads secrets directly from the database without caching', async () => {
        mockConnection.expect('selectManyRows', (_query, params) => {
            expect(params).toEqual([ 'ai-setting-gemini-api-key' ]);
            return [
                {
                    name: 'ai-setting-gemini-api-key',
                    value: encryptSecret('first-key'),
                },
            ];
        });

        mockConnection.expect('selectManyRows', (_query, params) => {
            expect(params).toEqual([ 'ai-setting-gemini-api-key' ]);
            return [
                {
                    name: 'ai-setting-gemini-api-key',
                    value: encryptSecret('rotated-key'),
                },
            ];
        });

        expect(await readSecret('ai-setting-gemini-api-key')).toBe('first-key');
        expect(await readSecret('ai-setting-gemini-api-key')).toBe('rotated-key');
    });

    it('returns undefined for missing secrets in readSecrets', async () => {
        mockConnection.expect('selectManyRows', () => [
            {
                name: 'integration-google-apikey',
                value: encryptSecret('google-secret'),
            },
        ]);

        const result = await readSecrets([
            'integration-google-apikey',
            'integration-twilio-account-auth-token',
        ]);

        expect(result).toEqual({
            'integration-google-apikey': 'google-secret',
            'integration-twilio-account-auth-token': undefined,
        });
    });

    it('encrypts values on write and deletes undefined entries in a transaction', async () => {
        let deletedParams: unknown[] | undefined;
        let insertedQuery: string | undefined;
        let insertedParams: unknown[] | undefined;

        mockConnection.expect('beginTransaction');
        mockConnection.expect('delete', (_query, params) => {
            deletedParams = params;
            return 1;
        });
        mockConnection.expect('insert', (query, params) => {
            insertedQuery = query;
            insertedParams = params;
            return 1;
        });
        mockConnection.expect('commit');

        await writeSecrets({
            'ai-setting-gemini-api-key': undefined,
            'integration-google-apikey': 'super-secret-value',
        });

        expect(deletedParams).toEqual([ 'ai-setting-gemini-api-key' ]);
        expect(insertedQuery).toMatch(/secret_value = value\(secret_value\)/i);
        expect(insertedQuery).toMatch(/secret_updated = value\(secret_updated\)/i);
        expect(insertedParams).toHaveLength(2);
        expect(insertedParams![0]).toBe('integration-google-apikey');
        expect(Buffer.isBuffer(insertedParams![1])).toBe(true);
        expect(
            kSecretType.transformValueFromDB(
                insertedParams![1],
                { requestedType: { type: 'EncryptedSecretsSecretValue' } } as unknown as
                    TypeAdapterValueFromDBContext,
                kNoopNext),
        ).toBe('super-secret-value');

        // Single-key writeSecret convenience wrapper:
        mockConnection.expect('beginTransaction');
        mockConnection.expect('insert', (_query, params) => {
            expect(params[0]).toBe('integration-animecon-password');
            expect(Buffer.isBuffer(params[1])).toBe(true);
            return 1;
        });
        mockConnection.expect('commit');

        await writeSecret('integration-animecon-password', 'my-password');
    });
});
