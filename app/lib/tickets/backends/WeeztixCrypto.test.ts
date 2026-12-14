// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { decryptWeeztixName, encryptWeeztixName, kAnonymizedNameSentinel } from './WeeztixCrypto';

describe('WeeztixCrypto', () => {
    const kKeyA = 'F4y%8wsHR!_fRML4Dg;ilT4{H2J5sSf<';
    const kKeyB = '0ySycf@=slZNkn.R9zX.n+OL2+H<=YQW';
    const kGuid = '550e8400-e29b-41d4-a716-446655440000';

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('roundtrips empty, ASCII, and multi-byte UTF-8 names with 17-byte overhead', () => {
        const samples = [
            '',
            'Jane Doe',
            'Renée van der Berg',
            '山田太郎 🎭✨',
            'A'.repeat(250),
        ];

        for (const sample of samples) {
            const encrypted = encryptWeeztixName('tickets', kGuid, sample);
            expect(encrypted).toBeInstanceOf(Uint8Array);
            expect(Buffer.isBuffer(encrypted)).toBe(true);
            expect(encrypted!.byteLength).toBe(Buffer.byteLength(sample, 'utf8') + 17);
            expect(decryptWeeztixName('tickets', kGuid, encrypted)).toBe(sample);
        }

        expect(encryptWeeztixName('orders', kGuid, null)).toBeNull();
        expect(encryptWeeztixName('orders', kGuid, undefined)).toBeNull();
        expect(decryptWeeztixName('orders', kGuid, null)).toBeUndefined();
        expect(decryptWeeztixName('orders', kGuid, undefined)).toBeUndefined();
    });

    it('encodes and decodes "(anonymized)" using the 1-byte 0x00 sentinel', () => {
        const encrypted = encryptWeeztixName('tickets', kGuid, '(anonymized)');
        expect(encrypted).toEqual(kAnonymizedNameSentinel);
        expect(Buffer.isBuffer(kAnonymizedNameSentinel)).toBe(true);
        expect(encrypted!.byteLength).toBe(1);
        expect(Array.from(encrypted!)).toEqual([ 0x00 ]);
        expect(decryptWeeztixName('tickets', kGuid, kAnonymizedNameSentinel)).toBe('(anonymized)');
    });

    it('rejects tampered ciphertexts, auth tags, truncated payloads, and wrong context', () => {
        const encrypted = encryptWeeztixName('orders', kGuid, 'Alice Example')!;

        // Flip a bit in the ciphertext:
        const tamperedCiphertext = new Uint8Array(encrypted);
        tamperedCiphertext[2] ^= 0x01;
        expect(() => decryptWeeztixName('orders', kGuid, tamperedCiphertext)).toThrow();

        // Flip a bit in the auth tag:
        const tamperedTag = new Uint8Array(encrypted);
        tamperedTag[tamperedTag.length - 1] ^= 0x80;
        expect(() => decryptWeeztixName('orders', kGuid, tamperedTag)).toThrow();

        // Truncated payload:
        expect(() => decryptWeeztixName('orders', kGuid, encrypted.subarray(0, 10)))
            .toThrow(/truncated/);

        // Context mismatch (wrong guid or wrong table):
        expect(() => decryptWeeztixName(
            'orders', '00000000-0000-0000-0000-000000000000', encrypted)).toThrow();
        expect(() => decryptWeeztixName('purchases', kGuid, encrypted)).toThrow();
    });

    it('supports zero-downtime key rotation via versioned key lists', () => {
        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `1:${kKeyA}`);
        const v1Encrypted = encryptWeeztixName('tickets', kGuid, 'Old Record')!;
        expect(v1Encrypted[0]).toBe(1);

        // Rotate to v2 primary while retaining v1 for reads:
        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `2:${kKeyB},1:${kKeyA}`);
        const v2Encrypted = encryptWeeztixName('tickets', kGuid, 'New Record')!;
        expect(v2Encrypted[0]).toBe(2);

        expect(decryptWeeztixName('tickets', kGuid, v1Encrypted)).toBe('Old Record');
        expect(decryptWeeztixName('tickets', kGuid, v2Encrypted)).toBe('New Record');

        // Removing v1 rejects v1 payloads while v2 continues to decrypt:
        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `2:${kKeyB}`);
        expect(() => decryptWeeztixName('tickets', kGuid, v1Encrypted))
            .toThrow(/Unknown Weeztix encryption key version: 1/);
        expect(decryptWeeztixName('tickets', kGuid, v2Encrypted)).toBe('New Record');
    });

    it('validates APP_WEEZTIX_ENCRYPTION_KEYS formatting, versions, and secret length', () => {
        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', '');
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/must be configured/);

        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', 'missing-colon');
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/Invalid/);

        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `0:${kKeyA}`);
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/version/);

        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `256:${kKeyA}`);
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/version/);

        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', `1:${kKeyA},1:${kKeyB}`);
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/Duplicate/);

        vi.stubEnv('APP_WEEZTIX_ENCRYPTION_KEYS', '1:too-short');
        expect(() => encryptWeeztixName('tickets', kGuid, 'Test')).toThrow(/at least 32/);
    });
});
