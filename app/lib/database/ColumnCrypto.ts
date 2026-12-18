// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    type DataTypeOfClass,
    type DefaultTypeAdapter,
    EqualableType,
    type TypeAdapter,
    type TypeAdapterValueFromDBContext,
    type TypeAdapterValueToDBContext,
} from 'ts-sql-query';
import crypto from 'node:crypto';

/**
 * Cipher algorithm used to encrypt sensitive database columns at rest.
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
 * Total byte overhead of the encrypted binary envelope:
 * 1-byte key version + 12-byte random nonce + 16-byte authentication tag.
 */
const kEnvelopeOverheadBytes = 1 + kNonceLengthBytes + kAuthTagLengthBytes;

/**
 * Fixed HKDF salt for deriving per-source encryption keys.
 */
const kHkdfSalt = Buffer.from('animecon-column-crypto-v1', 'utf8');

/**
 * Reserved 1-byte marker used to represent anonymized rows without decrypting them.
 */
const kAnonymizedMarkerByte = 0x00;

/**
 * Sentinel binary value stored in encrypted columns for anonymized rows.
 */
const kAnonymizedSentinel = Buffer.from([ kAnonymizedMarkerByte ]);

/**
 * Configuration options for an encrypted `ts-sql-query` column `TypeAdapter`.
 */
export interface EncryptedColumnOptions<TypeName extends string = string> {
    /**
     * Database table name, bound into the AAD to prevent cross-table ciphertext swapping.
     */
    table: string;

    /**
     * Database column name, bound into the AAD to prevent cross-column ciphertext swapping.
     */
    column: string;

    /**
     * Environment variable holding comma-separated `<version>:<secret>` key entries.
     */
    keysEnv: string;

    /**
     * Custom `ts-sql-query` type name handled by the generated data type class.
     */
    typeName: TypeName;

    /**
     * Optional plaintext label (such as `"(anonymized)"`) stored as the 1-byte `0x00` sentinel.
     */
    anonymizedLabel?: string;
}

/**
 * Derived encryption key for a single key version.
 */
interface DerivedKey {
    version: number;
    encKey: Buffer;
}

/**
 * Parsed key ring containing the primary write key and all configured decryption keys.
 */
interface KeyRing {
    primary: DerivedKey;
    byVersion: Map<number, DerivedKey>;
}

const keyRingCache = new Map<string, { raw: string; ring: KeyRing }>();
let cipherSupported: boolean | undefined;

/**
 * Parses a single `<version>:<secret>` entry from `keysEnv`.
 */
function parseKeyEntry(keysEnv: string, entry: string): { version: number; secret: string } {
    const colonIndex = entry.indexOf(':');
    if (colonIndex <= 0)
        throw new Error(`Invalid ${keysEnv} entry: expected "<version>:<secret>".`);

    const versionStr = entry.slice(0, colonIndex).trim();
    const secret = entry.slice(colonIndex + 1);
    const version = Number(versionStr);

    if (!Number.isInteger(version) || version < 1 || version > 255 ||
        String(version) !== versionStr)
    {
        throw new Error(`Invalid ${keysEnv} encryption key version: "${versionStr}".`);
    }

    if (secret.length < kMinimumSecretLength) {
        throw new Error(
            `${keysEnv} encryption key v${version} must be at least ${kMinimumSecretLength} ` +
            'characters long.');
    }

    return { version, secret };
}

/**
 * Derives a domain-separated AES-256 encryption key for the given `keysEnv`, `version`, and
 * `secret`.
 */
function deriveKey(keysEnv: string, version: number, secret: string): DerivedKey {
    const ikm = Buffer.from(secret, 'utf8');
    const encKey = Buffer.from(crypto.hkdfSync(
        'sha256', ikm, kHkdfSalt,
        Buffer.from(`animecon:column-enc:${keysEnv}:v${version}`, 'utf8'),
        kKeyLengthBytes));

    return { version, encKey };
}

/**
 * Lazily loads, validates, and caches the key ring for `keysEnv`.
 */
function getKeyRing(keysEnv: string): KeyRing {
    if (cipherSupported === undefined)
        cipherSupported = crypto.getCiphers().includes(kAlgorithm);

    if (!cipherSupported) {
        throw new Error(
            `Cipher "${kAlgorithm}" is not supported by this Node.js runtime; Node 26.8.0+ is ` +
            'required.');
    }

    const raw = process.env[keysEnv];
    if (!raw?.trim())
        throw new Error(`${keysEnv} must be configured.`);

    const cached = keyRingCache.get(keysEnv);
    if (cached && cached.raw === raw)
        return cached.ring;

    const entries = raw.split(',').map(part => part.trim()).filter(Boolean);
    if (!entries.length)
        throw new Error(`${keysEnv} must contain at least one key.`);

    const byVersion = new Map<number, DerivedKey>();
    let primary: DerivedKey | undefined;

    for (const entry of entries) {
        const { version, secret } = parseKeyEntry(keysEnv, entry);
        if (byVersion.has(version))
            throw new Error(`Duplicate ${keysEnv} encryption key version: ${version}.`);

        const derived = deriveKey(keysEnv, version, secret);
        byVersion.set(version, derived);
        if (!primary)
            primary = derived;
    }

    const ring: KeyRing = { primary: primary!, byVersion };
    keyRingCache.set(keysEnv, { raw, ring });
    return ring;
}

/**
 * Builds length-prefixed Additional Authenticated Data (AAD) binding `table`, `column`, and
 * `keyVersion` to the ciphertext.
 */
function buildAad(table: string, column: string, keyVersion: number): Buffer {
    const tableBuf = Buffer.from(table, 'utf8');
    const columnBuf = Buffer.from(column, 'utf8');
    const aad = Buffer.alloc(2 + tableBuf.length + 2 + columnBuf.length + 1);

    let offset = 0;
    aad.writeUInt16BE(tableBuf.length, offset);
    offset += 2;
    tableBuf.copy(aad, offset);
    offset += tableBuf.length;

    aad.writeUInt16BE(columnBuf.length, offset);
    offset += 2;
    columnBuf.copy(aad, offset);
    offset += columnBuf.length;

    aad.writeUInt8(keyVersion, offset);
    return aad;
}

/**
 * Creates a `ts-sql-query` data type class that transparently encrypts and decrypts string values
 * stored in a binary (`VARBINARY` / `BLOB`) database column using AES-256-GCM-SIV.
 *
 * Binary envelope: `[version (1B) | nonce (12B) | ciphertext | authTag (16B)]` (29-byte overhead).
 */
export function createEncryptedColumnType<const TypeName extends string>(
    options: EncryptedColumnOptions<TypeName>,
): DataTypeOfClass<EqualableType<string, TypeName>> &
    Required<Pick<TypeAdapter, 'transformValueFromDB' | 'transformValueToDB'>> {
    const { anonymizedLabel, column, keysEnv, table, typeName } = options;

    abstract class EncryptedColumnType extends EqualableType<string, TypeName> {
        static override readonly type = typeName;

        static override transformValueFromDB(
            value: unknown,
            context: TypeAdapterValueFromDBContext,
            next: DefaultTypeAdapter,
        ): unknown {
            if (context.requestedType.type !== typeName)
                return next.transformValueFromDB(value, context);

            if (value === null || value === undefined)
                return value;  // pass-through nullish values

            if (!(value instanceof Uint8Array)) {
                throw new Error(
                    `Unable to decrypt ${table}.${column}: expected binary value, received ` +
                    `${typeof value}.`);
            }

            if (anonymizedLabel !== undefined &&
                value.byteLength === 1 && value[0] === kAnonymizedMarkerByte)
            {
                return anonymizedLabel;
            }

            if (value.byteLength < kEnvelopeOverheadBytes)
                throw new Error(`Encrypted payload for ${table}.${column} is truncated.`);

            const keyVersion = value[0];
            const { byVersion } = getKeyRing(keysEnv);
            const key = byVersion.get(keyVersion);
            if (!key)
                throw new Error(`Unknown ${keysEnv} encryption key version: ${keyVersion}.`);

            const nonce = value.subarray(1, 1 + kNonceLengthBytes);
            const ciphertext =
                value.subarray(1 + kNonceLengthBytes, value.byteLength - kAuthTagLengthBytes);
            const authTag = value.subarray(value.byteLength - kAuthTagLengthBytes);

            const decipher = crypto.createDecipheriv(
                kAlgorithm as crypto.CipherGCMTypes, key.encKey, nonce);
            decipher.setAuthTag(authTag);
            decipher.setAAD(buildAad(table, column, keyVersion));

            return Buffer.concat([
                decipher.update(ciphertext),
                decipher.final(),
            ]).toString('utf8');
        }

        static override transformValueToDB(
            value: unknown,
            context: TypeAdapterValueToDBContext,
            next: DefaultTypeAdapter,
        ): unknown {
            if (context.requestedType.type !== typeName)
                return next.transformValueToDB(value, context);

            if (value === null || value === undefined)
                return value;  // pass-through nullish values

            if (typeof value !== 'string') {
                throw new Error(
                    `Unable to encrypt ${table}.${column}: expected string value, received ` +
                    `${typeof value}.`);
            }

            if (anonymizedLabel !== undefined && value === anonymizedLabel)
                return kAnonymizedSentinel;

            const { primary } = getKeyRing(keysEnv);
            const nonce = crypto.randomBytes(kNonceLengthBytes);

            const cipher = crypto.createCipheriv(
                kAlgorithm as crypto.CipherGCMTypes, primary.encKey, nonce);
            cipher.setAAD(buildAad(table, column, primary.version));

            const ciphertext = cipher.update(Buffer.from(value, 'utf8'));
            const finalBlock = cipher.final();
            const authTag = cipher.getAuthTag();

            const output = Buffer.alloc(
                1 + kNonceLengthBytes + ciphertext.length + finalBlock.length + authTag.length);
            output[0] = primary.version;
            output.set(nonce, 1);
            output.set(ciphertext, 1 + kNonceLengthBytes);
            output.set(finalBlock, 1 + kNonceLengthBytes + ciphertext.length);
            output.set(authTag, 1 + kNonceLengthBytes + ciphertext.length + finalBlock.length);

            return output;
        }
    }

    return EncryptedColumnType as unknown as DataTypeOfClass<EqualableType<string, TypeName>> &
        Required<Pick<TypeAdapter, 'transformValueFromDB' | 'transformValueToDB'>>;
}
