// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type {
    DefaultTypeAdapter,
    TypeAdapterValueFromDBContext,
    TypeAdapterValueToDBContext,
} from 'ts-sql-query';

import { BlobType } from './BlobTypeAdapter';

describe('BlobType', () => {
    const kFromContext = {
        requestedType: { type: 'Blob' },
    } as unknown as TypeAdapterValueFromDBContext;
    const kToContext = {
        requestedType: { type: 'Blob' },
    } as unknown as TypeAdapterValueToDBContext;

    const kNext: DefaultTypeAdapter = {
        transformValueFromDB(value: unknown): unknown { return value; },
        transformValueToDB(value: unknown): unknown { return value; },
        transformPlaceholder(): string { return ''; },
        transformProjection(sql: string): string { return sql; },
    };

    it('should encode Uint8Array values as Node Buffers for MariaDB', () => {
        expect(BlobType.transformValueToDB(null, kToContext, kNext)).toBeNull();
        expect(BlobType.transformValueToDB(undefined, kToContext, kNext)).toBeUndefined();

        const bytes = new Uint8Array([ 0x52, 0x49, 0x46, 0x46 ]);
        const encoded = BlobType.transformValueToDB(bytes, kToContext, kNext);
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        // Subarray views with a non-zero byteOffset must preserve only the view slice.
        const backing = new Uint8Array([ 0x00, 0x01, 0x52, 0x49, 0x46, 0x46, 0x99 ]);
        const slice = backing.subarray(2, 6);
        const encodedSlice = BlobType.transformValueToDB(slice, kToContext, kNext);
        expect(Buffer.isBuffer(encodedSlice)).toBe(true);
        expect(Array.from(encodedSlice as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        const buffer = Buffer.from([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(BlobType.transformValueToDB(buffer, kToContext, kNext)).toBe(buffer);

        expect(() => BlobType.transformValueToDB('not-a-blob', kToContext, kNext)).toThrow();
    });

    it('should decode Buffer and Uint8Array values from the database', () => {
        expect(BlobType.transformValueFromDB(null, kFromContext, kNext)).toBeNull();
        expect(BlobType.transformValueFromDB(undefined, kFromContext, kNext)).toBeUndefined();

        const buffer = Buffer.from([ 0x52, 0x49, 0x46, 0x46 ]);
        expect(BlobType.transformValueFromDB(buffer, kFromContext, kNext)).toBe(buffer);

        const bytes = new Uint8Array([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(BlobType.transformValueFromDB(bytes, kFromContext, kNext)).toBe(bytes);

        expect(() => BlobType.transformValueFromDB('not-a-blob', kFromContext, kNext)).toThrow();
    });
});
