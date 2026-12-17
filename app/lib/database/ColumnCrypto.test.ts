// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DefaultTypeAdapter } from 'ts-sql-query/TypeAdapter';

import { createEncryptedColumnAdapter } from './ColumnCrypto';

describe('ColumnCrypto', () => {
    const kEnvVar = 'APP_TEST_COLUMN_ENCRYPTION_KEYS';
    const kOtherEnvVar = 'APP_OTHER_COLUMN_ENCRYPTION_KEYS';
    const kKeyA = 'F4y%8wsHR!_fRML4Dg;ilT4{H2J5sSf<';
    const kKeyB = '0ySycf@=slZNkn.R9zX.n+OL2+H<=YQW';

    const kNext: DefaultTypeAdapter = {
        transformValueFromDB(value: unknown): unknown { return value; },
        transformValueToDB(value: unknown): unknown { return value; },
        transformPlaceholder(): string { return ''; },
    };

    const kTypeName = 'EncryptedTestValue';

    beforeEach(() => {
        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('roundtrips empty, ASCII, and multi-byte UTF-8 strings with 29-byte overhead', () => {
        const adapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const samples = [
            '',
            'Jane Doe',
            'Renée van der Berg',
            '山田太郎 🎭✨',
            'A'.repeat(250),
        ];

        for (const sample of samples) {
            const encrypted = adapter.transformValueToDB(sample, kTypeName, kNext) as Buffer;
            expect(Buffer.isBuffer(encrypted)).toBe(true);
            expect(encrypted.byteLength).toBe(Buffer.byteLength(sample, 'utf8') + 29);
            expect(adapter.transformValueFromDB(encrypted, kTypeName, kNext)).toBe(sample);
        }

        // Subarray views with a non-zero byteOffset must decrypt cleanly.
        const encrypted = adapter.transformValueToDB('Slice Test', kTypeName, kNext) as Buffer;
        const padded = new Uint8Array(encrypted.byteLength + 4);
        padded.set(encrypted, 2);
        const view = padded.subarray(2, 2 + encrypted.byteLength);
        expect(adapter.transformValueFromDB(view, kTypeName, kNext)).toBe('Slice Test');

        // Nullish values pass through unchanged.
        expect(adapter.transformValueToDB(null, kTypeName, kNext)).toBeNull();
        expect(adapter.transformValueToDB(undefined, kTypeName, kNext)).toBeUndefined();
        expect(adapter.transformValueFromDB(null, kTypeName, kNext)).toBeNull();
        expect(adapter.transformValueFromDB(undefined, kTypeName, kNext)).toBeUndefined();

        // Unrelated column types delegate to `next`.
        expect(adapter.transformValueToDB('plain', 'OtherType', kNext)).toBe('plain');
        expect(adapter.transformValueFromDB('plain', 'OtherType', kNext)).toBe('plain');
    });

    it('produces distinct ciphertexts for identical plaintexts using random nonces', () => {
        const adapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        });

        const first = adapter.transformValueToDB('owner@example.com', kTypeName, kNext) as Buffer;
        const second = adapter.transformValueToDB('owner@example.com', kTypeName, kNext) as Buffer;

        expect(first.equals(second)).toBe(false);
        expect(adapter.transformValueFromDB(first, kTypeName, kNext)).toBe('owner@example.com');
        expect(adapter.transformValueFromDB(second, kTypeName, kNext)).toBe('owner@example.com');
    });

    it('supports the 1-byte 0x00 sentinel only when anonymizedLabel is configured', () => {
        const withSentinel = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'users_events_preferences_refunds',
            column: 'refund_account_iban',
            typeName: kTypeName,
            anonymizedLabel: '(anonymized)',
        });

        const encoded = withSentinel.transformValueToDB('(anonymized)', kTypeName, kNext) as Buffer;
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded)).toEqual([ 0x00 ]);
        expect(withSentinel.transformValueFromDB(encoded, kTypeName, kNext)).toBe('(anonymized)');

        const withoutSentinel = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const encrypted = withoutSentinel.transformValueToDB(
            '(anonymized)', kTypeName, kNext) as Buffer;
        expect(encrypted.byteLength).toBe(Buffer.byteLength('(anonymized)', 'utf8') + 29);
        expect(() => withoutSentinel.transformValueFromDB(encoded, kTypeName, kNext))
            .toThrow(/truncated/);
    });

    it('rejects tampered ciphertexts, tags, truncated payloads, and swaps', () => {
        const nameAdapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const emailAdapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        });

        const otherTableAdapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'other_table',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const encrypted = nameAdapter.transformValueToDB(
            'Alice Example', kTypeName, kNext) as Buffer;

        // Flip a bit in the nonce:
        const tamperedNonce = Buffer.from(encrypted);
        tamperedNonce[1] ^= 0x01;
        expect(() => nameAdapter.transformValueFromDB(tamperedNonce, kTypeName, kNext)).toThrow();

        // Flip a bit in the ciphertext:
        const tamperedCiphertext = Buffer.from(encrypted);
        tamperedCiphertext[14] ^= 0x01;
        expect(() => nameAdapter.transformValueFromDB(tamperedCiphertext, kTypeName, kNext))
            .toThrow();

        // Flip a bit in the auth tag:
        const tamperedTag = Buffer.from(encrypted);
        tamperedTag[tamperedTag.length - 1] ^= 0x80;
        expect(() => nameAdapter.transformValueFromDB(tamperedTag, kTypeName, kNext)).toThrow();

        // Truncated payload:
        expect(() => nameAdapter.transformValueFromDB(encrypted.subarray(0, 20), kTypeName, kNext))
            .toThrow(/truncated/);

        // Cross-column and cross-table swaps must fail AAD verification:
        expect(() => emailAdapter.transformValueFromDB(encrypted, kTypeName, kNext)).toThrow();
        expect(() => otherTableAdapter.transformValueFromDB(encrypted, kTypeName, kNext)).toThrow();

        // Even with the same raw secret, a different envVar derives a distinct key:
        vi.stubEnv(kOtherEnvVar, `1:${kKeyA}`);
        const otherSourceAdapter = createEncryptedColumnAdapter({
            keysEnv: kOtherEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });
        expect(() => otherSourceAdapter.transformValueFromDB(encrypted, kTypeName, kNext))
            .toThrow();

        // Non-string / non-binary values are rejected:
        expect(() => nameAdapter.transformValueToDB(12345, kTypeName, kNext))
            .toThrow(/expected string/);
        expect(() => nameAdapter.transformValueFromDB('not-binary', kTypeName, kNext))
            .toThrow(/expected binary/);
    });

    it('supports zero-downtime key rotation via versioned key lists', () => {
        const adapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
        const v1Encrypted = adapter.transformValueToDB('Old Record', kTypeName, kNext) as Buffer;
        expect(v1Encrypted[0]).toBe(1);

        // Rotate to v2 primary while keeping v1 for decryption:
        vi.stubEnv(kEnvVar, `2:${kKeyB},1:${kKeyA}`);
        const v2Encrypted = adapter.transformValueToDB('New Record', kTypeName, kNext) as Buffer;
        expect(v2Encrypted[0]).toBe(2);

        expect(adapter.transformValueFromDB(v1Encrypted, kTypeName, kNext)).toBe('Old Record');
        expect(adapter.transformValueFromDB(v2Encrypted, kTypeName, kNext)).toBe('New Record');

        // Removing v1 rejects v1 payloads while v2 continues to decrypt:
        vi.stubEnv(kEnvVar, `2:${kKeyB}`);
        expect(() => adapter.transformValueFromDB(v1Encrypted, kTypeName, kNext))
            .toThrow(new RegExp(`Unknown ${kEnvVar} encryption key version: 1`));
        expect(adapter.transformValueFromDB(v2Encrypted, kTypeName, kNext)).toBe('New Record');
    });

    it('validates key ring formatting, versions, and secret length', () => {
        const adapter = createEncryptedColumnAdapter({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        vi.stubEnv(kEnvVar, '');
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext))
            .toThrow(/must be configured/);

        vi.stubEnv(kEnvVar, 'missing-colon');
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext)).toThrow(/Invalid/);

        vi.stubEnv(kEnvVar, `0:${kKeyA}`);
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext)).toThrow(/version/);

        vi.stubEnv(kEnvVar, `256:${kKeyA}`);
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext)).toThrow(/version/);

        vi.stubEnv(kEnvVar, `1:${kKeyA},1:${kKeyB}`);
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext)).toThrow(/Duplicate/);

        vi.stubEnv(kEnvVar, '1:too-short');
        expect(() => adapter.transformValueToDB('Test', kTypeName, kNext)).toThrow(/at least 32/);
    });
});
