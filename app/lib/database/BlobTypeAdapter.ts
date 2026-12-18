// Copyright 2024 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import {
    type DefaultTypeAdapter,
    EqualableType,
    type TypeAdapterValueFromDBContext,
    type TypeAdapterValueToDBContext,
} from 'ts-sql-query';

/**
 * Custom `ts-sql-query` data type to translate between BLOB / VARBINARY fields in the database and
 * a JavaScript `Uint8Array<ArrayBuffer>` representation.
 */
export abstract class BlobType extends EqualableType<Uint8Array<ArrayBuffer>, 'Blob'> {
    static override readonly type = 'Blob';

    static override transformValueFromDB(
        value: unknown,
        context: TypeAdapterValueFromDBContext,
        next: DefaultTypeAdapter,
    ): unknown {
        if (context.requestedType.type !== 'Blob')
            return next.transformValueFromDB(value, context);

        if (value === null || value === undefined)
            return value;  // pass-through nullsy values

        if (value instanceof Uint8Array)
            return value;

        throw new Error(`Unable to decode a Blob field from the database: ${value}`);
    }

    static override transformValueToDB(
        value: unknown,
        context: TypeAdapterValueToDBContext,
        next: DefaultTypeAdapter,
    ): unknown {
        if (context.requestedType.type !== 'Blob')
            return next.transformValueToDB(value, context);

        if (value === null || value === undefined)
            return value;  // pass-through nullsy values

        if (value instanceof Uint8Array) {
            return Buffer.isBuffer(value)
                ? value
                : Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        }

        throw new Error(`Unable to encode a Blob field to the database: ${value}`);
    }
}
