// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { createEncryptedColumnAdapter } from '@lib/database/ColumnCrypto';
import { readSecret, readSecrets, writeSecret, writeSecrets } from './Secrets';
import { useMockConnection } from '@lib/database/ConnectionMock';

const kSecretAdapter = createEncryptedColumnAdapter({
    table: 'secrets',
    column: 'secret_value',
    keysEnv: 'APP_ENCRYPTED_COLUMN_KEYS_SECRETS',
    typeName: 'EncryptedSecretsSecretValue',
});

const kNoopNext = {
    transformValueFromDB: (value: unknown) => value,
    transformValueToDB: (value: unknown) => value,
    transformPlaceholder: () => '',
};

function encryptSecret(value: string): Buffer {
    return kSecretAdapter.transformValueToDB(
        value, 'EncryptedSecretsSecretValue', kNoopNext) as Buffer;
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
        let insertedParams: unknown[] | undefined;

        mockConnection.expect('beginTransaction');
        mockConnection.expect('delete', (_query, params) => {
            deletedParams = params;
            return 1;
        });
        mockConnection.expect('insert', (_query, params) => {
            insertedParams = params;
            return 1;
        });
        mockConnection.expect('commit');

        await writeSecrets({
            'ai-setting-gemini-api-key': undefined,
            'integration-google-apikey': 'super-secret-value',
        });

        expect(deletedParams).toEqual([ 'ai-setting-gemini-api-key' ]);
        expect(insertedParams).toHaveLength(2);
        expect(insertedParams![0]).toBe('integration-google-apikey');
        expect(Buffer.isBuffer(insertedParams![1])).toBe(true);
        expect(
            kSecretAdapter.transformValueFromDB(
                insertedParams![1], 'EncryptedSecretsSecretValue', kNoopNext),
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
