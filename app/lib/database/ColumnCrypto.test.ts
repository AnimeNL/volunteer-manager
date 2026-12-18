// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type {
    DefaultTypeAdapter,
    TypeAdapterValueFromDBContext,
    TypeAdapterValueToDBContext,
} from 'ts-sql-query';

import { createEncryptedColumnType } from './ColumnCrypto';

describe('ColumnCrypto', () => {
    const kEnvVar = 'APP_TEST_COLUMN_ENCRYPTION_KEYS';
    const kOtherEnvVar = 'APP_OTHER_COLUMN_ENCRYPTION_KEYS';
    const kKeyA = 'F4y%8wsHR!_fRML4Dg;ilT4{H2J5sSf<';
    const kKeyB = '0ySycf@=slZNkn.R9zX.n+OL2+H<=YQW';

    const kNext: DefaultTypeAdapter = {
        transformValueFromDB(value: unknown): unknown { return value; },
        transformValueToDB(value: unknown): unknown { return value; },
        transformPlaceholder(): string { return ''; },
        transformProjection(sql: string): string { return sql; },
    };

    const kTypeName = 'EncryptedTestValue';
    const kFromContext = {
        requestedType: { type: kTypeName },
    } as unknown as TypeAdapterValueFromDBContext;
    const kToContext = {
        requestedType: { type: kTypeName },
    } as unknown as TypeAdapterValueToDBContext;
    const kOtherFromContext = {
        requestedType: { type: 'OtherType' },
    } as unknown as TypeAdapterValueFromDBContext;
    const kOtherToContext = {
        requestedType: { type: 'OtherType' },
    } as unknown as TypeAdapterValueToDBContext;

    beforeEach(() => {
        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('roundtrips empty, ASCII, and multi-byte UTF-8 strings with 29-byte overhead', () => {
        const EncryptedType = createEncryptedColumnType({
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
            const encrypted = EncryptedType.transformValueToDB(sample, kToContext, kNext) as Buffer;
            expect(Buffer.isBuffer(encrypted)).toBe(true);
            expect(encrypted.byteLength).toBe(Buffer.byteLength(sample, 'utf8') + 29);
            expect(EncryptedType.transformValueFromDB(encrypted, kFromContext, kNext)).toBe(sample);
        }

        // Subarray views with a non-zero byteOffset must decrypt cleanly.
        const encrypted = EncryptedType.transformValueToDB(
            'Slice Test', kToContext, kNext) as Buffer;
        const padded = new Uint8Array(encrypted.byteLength + 4);
        padded.set(encrypted, 2);
        const view = padded.subarray(2, 2 + encrypted.byteLength);
        expect(EncryptedType.transformValueFromDB(view, kFromContext, kNext)).toBe('Slice Test');

        // Nullish values pass through unchanged.
        expect(EncryptedType.transformValueToDB(null, kToContext, kNext)).toBeNull();
        expect(EncryptedType.transformValueToDB(undefined, kToContext, kNext)).toBeUndefined();
        expect(EncryptedType.transformValueFromDB(null, kFromContext, kNext)).toBeNull();
        expect(EncryptedType.transformValueFromDB(undefined, kFromContext, kNext)).toBeUndefined();

        // Unrelated column types delegate to `next`.
        expect(EncryptedType.transformValueToDB('plain', kOtherToContext, kNext)).toBe('plain');
        expect(EncryptedType.transformValueFromDB('plain', kOtherFromContext, kNext)).toBe('plain');
    });

    it('produces distinct ciphertexts for identical plaintexts using random nonces', () => {
        const EncryptedType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        });

        const first = EncryptedType.transformValueToDB(
            'owner@example.com', kToContext, kNext) as Buffer;
        const second = EncryptedType.transformValueToDB(
            'owner@example.com', kToContext, kNext) as Buffer;

        expect(first.equals(second)).toBe(false);
        expect(EncryptedType.transformValueFromDB(first, kFromContext, kNext))
            .toBe('owner@example.com');
        expect(EncryptedType.transformValueFromDB(second, kFromContext, kNext))
            .toBe('owner@example.com');
    });

    it('supports the 1-byte 0x00 sentinel only when anonymizedLabel is configured', () => {
        const WithSentinel = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'users_events_preferences_refunds',
            column: 'refund_account_iban',
            typeName: kTypeName,
            anonymizedLabel: '(anonymized)',
        });

        const encoded = WithSentinel.transformValueToDB(
            '(anonymized)', kToContext, kNext) as Buffer;
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded)).toEqual([ 0x00 ]);
        expect(WithSentinel.transformValueFromDB(encoded, kFromContext, kNext))
            .toBe('(anonymized)');

        const WithoutSentinel = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const encrypted = WithoutSentinel.transformValueToDB(
            '(anonymized)', kToContext, kNext) as Buffer;
        expect(encrypted.byteLength).toBe(Buffer.byteLength('(anonymized)', 'utf8') + 29);
        expect(() => WithoutSentinel.transformValueFromDB(encoded, kFromContext, kNext))
            .toThrow(/truncated/);
    });

    it('rejects tampered ciphertexts, tags, truncated payloads, and swaps', () => {
        const NameType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const EmailType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_email',
            typeName: kTypeName,
        });

        const OtherTableType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'other_table',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        const encrypted = NameType.transformValueToDB(
            'Alice Example', kToContext, kNext) as Buffer;

        // Flip a bit in the nonce:
        const tamperedNonce = Buffer.from(encrypted);
        tamperedNonce[1] ^= 0x01;
        expect(() => NameType.transformValueFromDB(tamperedNonce, kFromContext, kNext)).toThrow();

        // Flip a bit in the ciphertext:
        const tamperedCiphertext = Buffer.from(encrypted);
        tamperedCiphertext[14] ^= 0x01;
        expect(() => NameType.transformValueFromDB(tamperedCiphertext, kFromContext, kNext))
            .toThrow();

        // Flip a bit in the auth tag:
        const tamperedTag = Buffer.from(encrypted);
        tamperedTag[tamperedTag.length - 1] ^= 0x80;
        expect(() => NameType.transformValueFromDB(tamperedTag, kFromContext, kNext)).toThrow();

        // Truncated payload:
        expect(() => NameType.transformValueFromDB(encrypted.subarray(0, 20), kFromContext, kNext))
            .toThrow(/truncated/);

        // Cross-column and cross-table swaps must fail AAD verification:
        expect(() => EmailType.transformValueFromDB(encrypted, kFromContext, kNext)).toThrow();
        expect(() => OtherTableType.transformValueFromDB(encrypted, kFromContext, kNext)).toThrow();

        // Even with the same raw secret, a different envVar derives a distinct key:
        vi.stubEnv(kOtherEnvVar, `1:${kKeyA}`);
        const OtherSourceType = createEncryptedColumnType({
            keysEnv: kOtherEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });
        expect(() => OtherSourceType.transformValueFromDB(encrypted, kFromContext, kNext))
            .toThrow();

        // Non-string / non-binary values are rejected:
        expect(() => NameType.transformValueToDB(12345, kToContext, kNext))
            .toThrow(/expected string/);
        expect(() => NameType.transformValueFromDB('not-binary', kFromContext, kNext))
            .toThrow(/expected binary/);
    });

    it('supports zero-downtime key rotation via versioned key lists', () => {
        const EncryptedType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        vi.stubEnv(kEnvVar, `1:${kKeyA}`);
        const v1Encrypted = EncryptedType.transformValueToDB(
            'Old Record', kToContext, kNext) as Buffer;
        expect(v1Encrypted[0]).toBe(1);

        // Rotate to v2 primary while keeping v1 for decryption:
        vi.stubEnv(kEnvVar, `2:${kKeyB},1:${kKeyA}`);
        const v2Encrypted = EncryptedType.transformValueToDB(
            'New Record', kToContext, kNext) as Buffer;
        expect(v2Encrypted[0]).toBe(2);

        expect(EncryptedType.transformValueFromDB(v1Encrypted, kFromContext, kNext))
            .toBe('Old Record');
        expect(EncryptedType.transformValueFromDB(v2Encrypted, kFromContext, kNext))
            .toBe('New Record');

        // Removing v1 rejects v1 payloads while v2 continues to decrypt:
        vi.stubEnv(kEnvVar, `2:${kKeyB}`);
        expect(() => EncryptedType.transformValueFromDB(v1Encrypted, kFromContext, kNext))
            .toThrow(new RegExp(`Unknown ${kEnvVar} encryption key version: 1`));
        expect(EncryptedType.transformValueFromDB(v2Encrypted, kFromContext, kNext))
            .toBe('New Record');
    });

    it('validates key ring formatting, versions, and secret length', () => {
        const EncryptedType = createEncryptedColumnType({
            keysEnv: kEnvVar,
            table: 'activities',
            column: 'activity_report_to_name',
            typeName: kTypeName,
        });

        vi.stubEnv(kEnvVar, '');
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/must be configured/);

        vi.stubEnv(kEnvVar, 'missing-colon');
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/Invalid/);

        vi.stubEnv(kEnvVar, `0:${kKeyA}`);
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/version/);

        vi.stubEnv(kEnvVar, `256:${kKeyA}`);
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/version/);

        vi.stubEnv(kEnvVar, `1:${kKeyA},1:${kKeyB}`);
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/Duplicate/);

        vi.stubEnv(kEnvVar, '1:too-short');
        expect(() => EncryptedType.transformValueToDB('Test', kToContext, kNext))
            .toThrow(/at least 32/);
    });
});
