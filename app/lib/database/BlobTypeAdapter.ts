// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DefaultTypeAdapter, TypeAdapter } from 'ts-sql-query/TypeAdapter';

/**
 * Type adapter to translate between BLOB fields in the database and a JavaScript Uint8Array
 * representation.
 */
export const BlobTypeAdapter = new class implements TypeAdapter {
    transformValueFromDB(value: unknown, type: string, next: DefaultTypeAdapter): unknown {
        if (type === 'Blob') {
            if (value === null || value === undefined)
                return value;  // pass-through nullsy values

            if (value instanceof Uint8Array)
                return value;

            throw new Error(`Unable to decode a Blob field from the database: ${value}`);
        }

        return next.transformValueFromDB(value, type);
    }

    transformValueToDB(value: unknown, type: string, next: DefaultTypeAdapter): unknown {
        if (type === 'Blob') {
            if (value === null || value === undefined)
                return value;  // pass-through nullsy values

            if (value instanceof Uint8Array) {
                return Buffer.isBuffer(value)
                    ? value
                    : Buffer.from(value.buffer, value.byteOffset, value.byteLength);
            }

            throw new Error(`Unable to encode a Blob field to the database: ${value}`);
        }

        return next.transformValueToDB(value, type);
    }
}
