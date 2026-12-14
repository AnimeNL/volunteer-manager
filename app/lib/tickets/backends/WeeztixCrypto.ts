// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import crypto from 'node:crypto';

/**
 * Cipher algorithm used to encrypt sensitive Weeztix name columns at rest.
 */
const kAlgorithm = 'aes-256-gcm-siv';

/**
 * Cryptographic parameter sizes for AES-256-GCM-SIV.
 */
const kKeyLengthBytes = 32;
const kNonceLengthBytes = 12;
const kAuthTagLengthBytes = 16;
const kMinimumSecretLength = 32;

/**
 * Fixed HKDF salt for deriving domain-separated encryption and nonce subkeys.
 */
const kHkdfSalt = Buffer.from('animecon-weeztix-name-v1', 'utf8');

/**
 * Reserved 1-byte marker used to represent anonymized rows without decrypting them.
 */
const kAnonymizedMarkerByte = 0x00;

/**
 * Plaintext label stored for anonymized rows prior to encryption.
 */
const kAnonymizedLabel = '(anonymized)';

/**
 * Sentinel binary value stored in encrypted Weeztix name columns for anonymized rows.
 */
export const kAnonymizedNameSentinel: Uint8Array<ArrayBuffer> =
    new Uint8Array([ kAnonymizedMarkerByte ]);

/**
 * Weeztix tables whose name column is encrypted at rest.
 */
export type WeeztixEncryptedTable = 'orders' | 'purchases' | 'tickets';

/**
 * Derived subkeys for a single versioned encryption key.
 */
interface DerivedKey {
    version: number;
    encKey: Buffer;
    nonceKey: Buffer;
}

/**
 * Parsed key ring containing the primary write key and all configured decryption keys.
 */
interface KeyRing {
    primary: DerivedKey;
    byVersion: Map<number, DerivedKey>;
}

let cachedRawKeys: string | undefined;
let cachedKeyRing: KeyRing | undefined;
let cipherSupported: boolean | undefined;

/**
 * Parses a single `version:secret` entry from `APP_WEEZTIX_ENCRYPTION_KEYS`.
 */
function parseKeyEntry(entry: string): { version: number; secret: string } {
    const colonIndex = entry.indexOf(':');
    if (colonIndex <= 0)
        throw new Error('Invalid APP_WEEZTIX_ENCRYPTION_KEYS entry: expected "<version>:<secret>".');

    const versionStr = entry.slice(0, colonIndex).trim();
    const secret = entry.slice(colonIndex + 1);
    const version = Number(versionStr);

    if (!Number.isInteger(version) || version < 1 || version > 255 ||
        String(version) !== versionStr)
    {
        throw new Error(`Invalid Weeztix encryption key version: "${versionStr}".`);
    }

    if (secret.length < kMinimumSecretLength) {
        throw new Error(
            `Weeztix encryption key v${version} must be at least ${kMinimumSecretLength} ` +
            'characters long.');
    }

    return { version, secret };
}

/**
 * Derives the encryption and nonce subkeys for the given `version` and `secret`.
 */
function deriveKey(version: number, secret: string): DerivedKey {
    const ikm = Buffer.from(secret, 'utf8');
    const encKey = Buffer.from(crypto.hkdfSync(
        'sha256', ikm, kHkdfSalt,
        Buffer.from(`animecon:weeztix-enc:v${version}`, 'utf8'),
        kKeyLengthBytes));
    const nonceKey = Buffer.from(crypto.hkdfSync(
        'sha256', ikm, kHkdfSalt,
        Buffer.from(`animecon:weeztix-nonce:v${version}`, 'utf8'),
        kKeyLengthBytes));

    return { version, encKey, nonceKey };
}

/**
 * Lazily loads, validates, and caches the Weeztix key ring from `APP_WEEZTIX_ENCRYPTION_KEYS`.
 */
function getKeyRing(): KeyRing {
    if (cipherSupported === undefined)
        cipherSupported = crypto.getCiphers().includes(kAlgorithm);

    if (!cipherSupported) {
        throw new Error(
            `Cipher "${kAlgorithm}" is not supported by this Node.js runtime; Node 26.8.0+ is ` +
            'required.');
    }

    const raw = process.env.APP_WEEZTIX_ENCRYPTION_KEYS;
    if (!raw?.trim())
        throw new Error('APP_WEEZTIX_ENCRYPTION_KEYS must be configured.');

    if (cachedKeyRing && cachedRawKeys === raw)
        return cachedKeyRing;

    const entries = raw.split(',').map(part => part.trim()).filter(Boolean);
    if (!entries.length)
        throw new Error('APP_WEEZTIX_ENCRYPTION_KEYS must contain at least one key.');

    const byVersion = new Map<number, DerivedKey>();
    let primary: DerivedKey | undefined;

    for (const entry of entries) {
        const { version, secret } = parseKeyEntry(entry);
        if (byVersion.has(version))
            throw new Error(`Duplicate Weeztix encryption key version: ${version}.`);

        const derived = deriveKey(version, secret);
        byVersion.set(version, derived);
        if (!primary)
            primary = derived;
    }

    cachedRawKeys = raw;
    cachedKeyRing = { primary: primary!, byVersion };
    return cachedKeyRing;
}

/**
 * Deterministically derives a 12-byte nonce from `nonceKey`, `table`, and `guid`.
 */
function deriveNonce(nonceKey: Buffer, table: WeeztixEncryptedTable, guid: string): Buffer {
    return crypto.createHmac('sha256', nonceKey)
        .update(`${table}:${guid}`, 'utf8')
        .digest()
        .subarray(0, kNonceLengthBytes);
}

/**
 * Builds length-prefixed Additional Authenticated Data (AAD) binding `table`, `guid`, and
 * `keyVersion` to the ciphertext.
 */
function buildAad(table: WeeztixEncryptedTable, guid: string, keyVersion: number): Buffer {
    const tableBuf = Buffer.from(table, 'utf8');
    const guidBuf = Buffer.from(guid, 'utf8');
    const aad = Buffer.allocUnsafe(2 + tableBuf.length + 2 + guidBuf.length + 1);

    let offset = 0;
    aad.writeUInt16BE(tableBuf.length, offset);
    offset += 2;
    tableBuf.copy(aad, offset);
    offset += tableBuf.length;

    aad.writeUInt16BE(guidBuf.length, offset);
    offset += 2;
    guidBuf.copy(aad, offset);
    offset += guidBuf.length;

    aad.writeUInt8(keyVersion, offset);
    return aad;
}

/**
 * Encrypts a Weeztix holder or order `plaintext` name for `table` and `guid`. Returns `null` for
 * nullish inputs and `kAnonymizedNameSentinel` (`0x00`) for `"(anonymized)"`.
 */
export function encryptWeeztixName(
    table: WeeztixEncryptedTable,
    guid: string,
    plaintext: string | null | undefined): Uint8Array<ArrayBuffer> | null
{
    if (plaintext === null || plaintext === undefined)
        return null;

    if (plaintext === kAnonymizedLabel)
        return kAnonymizedNameSentinel;

    const { primary } = getKeyRing();
    const nonce = deriveNonce(primary.nonceKey, table, guid);
    const aad = buildAad(table, guid, primary.version);

    const cipher = crypto.createCipheriv(
        kAlgorithm as crypto.CipherGCMTypes, primary.encKey, nonce);
    cipher.setAAD(aad);

    const plaintextBuf = Buffer.from(plaintext, 'utf8');
    const ciphertext = cipher.update(plaintextBuf);
    const finalBlock = cipher.final();
    const authTag = cipher.getAuthTag();

    const output = new Uint8Array(
        1 + ciphertext.length + finalBlock.length + authTag.length);
    output[0] = primary.version;
    output.set(ciphertext, 1);
    output.set(finalBlock, 1 + ciphertext.length);
    output.set(authTag, 1 + ciphertext.length + finalBlock.length);

    return output;
}

/**
 * Decrypts a binary Weeztix name column value for `table` and `guid`. Returns `undefined` for
 * nullish inputs and `"(anonymized)"` for the `0x00` sentinel.
 */
export function decryptWeeztixName(
    table: WeeztixEncryptedTable,
    guid: string,
    raw: Uint8Array | null | undefined): string | undefined
{
    if (!raw)
        return undefined;

    if (raw.byteLength === 1 && raw[0] === kAnonymizedMarkerByte)
        return kAnonymizedLabel;

    if (raw.byteLength < 1 + kAuthTagLengthBytes)
        throw new Error('Encrypted Weeztix name payload is truncated.');

    const keyVersion = raw[0];
    const { byVersion } = getKeyRing();
    const key = byVersion.get(keyVersion);
    if (!key)
        throw new Error(`Unknown Weeztix encryption key version: ${keyVersion}.`);

    const ciphertext = raw.subarray(1, raw.byteLength - kAuthTagLengthBytes);
    const authTag = raw.subarray(raw.byteLength - kAuthTagLengthBytes);

    const nonce = deriveNonce(key.nonceKey, table, guid);
    const aad = buildAad(table, guid, keyVersion);

    const decipher = crypto.createDecipheriv(
        kAlgorithm as crypto.CipherGCMTypes, key.encKey, nonce);
    decipher.setAuthTag(authTag);
    decipher.setAAD(aad);

    const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
    ]);

    return decrypted.toString('utf8');
}
