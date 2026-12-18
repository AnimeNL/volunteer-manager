// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { type DataTypeOfClass, type EqualableType, MockQueryRunner, Table } from 'ts-sql-query';

import { DBConnection } from './Connection';
import { createEncryptedColumnType } from './ColumnCrypto';

describe('ColumnCrypto', () => {
    const kEnvVar = 'APP_TEST_COLUMN_ENCRYPTION_KEYS';
    const kOtherEnvVar = 'APP_OTHER_COLUMN_ENCRYPTION_KEYS';
    const kKeyA = 'F4y%8wsHR!_fRML4Dg;ilT4{H2J5sSf<';
    const kKeyB = '0ySycf@=slZNkn.R9zX.n+OL2+H<=YQW';
    const kTypeName = 'EncryptedTestValue';

    function createHarness<const TypeName extends string>(
        EncryptedType: DataTypeOfClass<EqualableType<string, TypeName>>,
    ) {
        let capturedParam: unknown;
        let mockRow: Record<string, unknown> = {};

        const runner = new MockQueryRunner((queryType, _query, params) => {
            if (queryType === 'insert') {
                capturedParam = params[0];
                return 1;
            }
            return mockRow;
        }, { queryRunner: 'MariaDBQueryRunner' });
        // biome-ignore lint/correctness/useHookAtTopLevel: MockQueryRunner.useDatabase is not a React hook
        runner.useDatabase('mariaDB');

        const conn = new DBConnection(runner);
        const tTest = new class extends Table<DBConnection, 'TTest'> {
            val = this.optionalColumn('val', EncryptedType);
            constructor() { super('test'); }
        }();

        return {
            async encrypt(value: string | null) {
                await conn.insertInto(tTest).set({ val: value as any }).executeInsert();
                return capturedParam as Buffer | null;
            },
            async decrypt(value: unknown) {
                mockRow = { val: value };
                const row = await conn.selectFrom(tTest).select({ val: tTest.val })
                    .executeSelectOne();
                return row.val;
            },
        };
    }

    beforeEach(() => {
        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('roundtrips empty, ASCII, and multi-byte UTF-8 strings with 29-byte overhead', async () => {
        const harness = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));

        const samples = [
            '',
            'Jane Doe',
            'Renée van der Berg',
            '山田太郎 🎭✨',
            'A'.repeat(250),
        ];

        for (const sample of samples) {
            const encrypted = (await harness.encrypt(sample))!;
            expect(Buffer.isBuffer(encrypted)).toBe(true);
            expect(encrypted.byteLength).toBe(Buffer.byteLength(sample, 'utf8') + 29);
            expect(await harness.decrypt(encrypted)).toBe(sample);
        }

        // Subarray views with a non-zero byteOffset must decrypt cleanly.
        const encrypted = (await harness.encrypt('Slice Test'))!;
        const padded = new Uint8Array(encrypted.byteLength + 4);
        padded.set(encrypted, 2);
        const view = padded.subarray(2, 2 + encrypted.byteLength);
        expect(await harness.decrypt(view)).toBe('Slice Test');

        // Null values pass through unchanged.
        expect(await harness.encrypt(null)).toBeNull();
        expect(await harness.decrypt(null)).toBeUndefined();
    });

    it('produces distinct ciphertexts for identical plaintexts using random nonces', async () => {
        const harness = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        }));

        const first = (await harness.encrypt('owner@example.com'))!;
        const second = (await harness.encrypt('owner@example.com'))!;

        expect(first.equals(second)).toBe(false);
        expect(await harness.decrypt(first)).toBe('owner@example.com');
        expect(await harness.decrypt(second)).toBe('owner@example.com');
    });

    it('supports the 1-byte 0x00 sentinel only when anonymizedLabel is configured', async () => {
        const withSentinel = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'users_events_preferences_refunds',
            column: 'refund_account_iban',
            typeName: kTypeName,
            anonymizedLabel: '(anonymized)',
        }));

        const encoded = (await withSentinel.encrypt('(anonymized)'))!;
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded)).toEqual([ 0x00 ]);
        expect(await withSentinel.decrypt(encoded)).toBe('(anonymized)');

        const withoutSentinel = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));

        const encrypted = (await withoutSentinel.encrypt('(anonymized)'))!;
        expect(encrypted.byteLength).toBe(Buffer.byteLength('(anonymized)', 'utf8') + 29);
        await expect(withoutSentinel.decrypt(encoded)).rejects.toThrow(/truncated/);
    });

    it('rejects tampered ciphertexts, tags, truncated payloads, and swaps', async () => {
        const name = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));
        const email = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        }));
        const otherTable = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'other_table',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));

        const encrypted = (await name.encrypt('Alice Example'))!;

        // Flip a bit in the nonce:
        const tamperedNonce = Buffer.from(encrypted);
        tamperedNonce[1] ^= 0x01;
        await expect(name.decrypt(tamperedNonce)).rejects.toThrow();

        // Flip a bit in the ciphertext:
        const tamperedCiphertext = Buffer.from(encrypted);
        tamperedCiphertext[14] ^= 0x01;
        await expect(name.decrypt(tamperedCiphertext)).rejects.toThrow();

        // Flip a bit in the auth tag:
        const tamperedTag = Buffer.from(encrypted);
        tamperedTag[tamperedTag.length - 1] ^= 0x80;
        await expect(name.decrypt(tamperedTag)).rejects.toThrow();

        // Truncated payload:
        await expect(name.decrypt(encrypted.subarray(0, 20))).rejects.toThrow(/truncated/);

        // Cross-column and cross-table swaps must fail AAD verification:
        await expect(email.decrypt(encrypted)).rejects.toThrow();
        await expect(otherTable.decrypt(encrypted)).rejects.toThrow();

        // Even with the same raw secret, a different envVar derives a distinct key:
        vi.stubEnv(kOtherEnvVar, `1:${kKeyA}`);
        const otherSource = createHarness(createEncryptedColumnType({
            keysEnv: kOtherEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));
        await expect(otherSource.decrypt(encrypted)).rejects.toThrow();

        // Non-string / non-binary values are rejected:
        await expect(name.encrypt(12345 as any)).rejects.toThrow(/expected string/);
        await expect(name.decrypt('not-binary')).rejects.toThrow(/expected binary/);
    });

    it('supports zero-downtime key rotation via versioned key lists', async () => {
        const harness = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));

        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
        const v1Encrypted = (await harness.encrypt('Old Record'))!;
        expect(v1Encrypted[0]).toBe(1);

        // Rotate to v2 primary while keeping v1 for decryption:
        vi.stubEnv(kEnvVar, `2:${kKeyB},1:${kKeyA}`);
        const v2Encrypted = (await harness.encrypt('New Record'))!;
        expect(v2Encrypted[0]).toBe(2);

        expect(await harness.decrypt(v1Encrypted)).toBe('Old Record');
        expect(await harness.decrypt(v2Encrypted)).toBe('New Record');

        // Removing v1 rejects v1 payloads while v2 continues to decrypt:
        vi.stubEnv(kEnvVar, `2:${kKeyB}`);
        await expect(harness.decrypt(v1Encrypted))
            .rejects.toThrow(new RegExp(`Unknown ${kEnvVar} encryption key version: 1`));
        expect(await harness.decrypt(v2Encrypted)).toBe('New Record');
    });

    it('validates key ring formatting, versions, and secret length', async () => {
        const harness = createHarness(createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        }));

        vi.stubEnv(kEnvVar, '');
        await expect(harness.encrypt('Test')).rejects.toThrow(/must be configured/);

        vi.stubEnv(kEnvVar, 'missing-colon');
        await expect(harness.encrypt('Test')).rejects.toThrow(/Invalid/);

        vi.stubEnv(kEnvVar, `0:${kKeyA}`);
        await expect(harness.encrypt('Test')).rejects.toThrow(/version/);

        vi.stubEnv(kEnvVar, `256:${kKeyA}`);
        await expect(harness.encrypt('Test')).rejects.toThrow(/version/);

        vi.stubEnv(kEnvVar, `1:${kKeyA},1:${kKeyB}`);
        await expect(harness.encrypt('Test')).rejects.toThrow(/Duplicate/);

        vi.stubEnv(kEnvVar, '1:too-short');
        await expect(harness.encrypt('Test')).rejects.toThrow(/at least 32/);
    });
});
