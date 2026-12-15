// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { DefaultTypeAdapter } from 'ts-sql-query/TypeAdapter';

import { BlobTypeAdapter } from './BlobTypeAdapter';

describe('BlobTypeAdapter', () => {
    const adapter = BlobTypeAdapter;

    const kNext: DefaultTypeAdapter = {
        transformValueFromDB(value: unknown, type: string): unknown { return value; },
        transformValueToDB(value: unknown, type: string): unknown { return value; },
        transformPlaceholder(
            placeholder: string, type: string, forceTypeCast: boolean,
            valueSentToDB: unknown): string { return ''; },
    };

    it('should encode Uint8Array values as Node Buffers for MariaDB', () => {
        expect(adapter.transformValueToDB(null, 'Blob', kNext)).toBeNull();
        expect(adapter.transformValueToDB(undefined, 'Blob', kNext)).toBeUndefined();

        const bytes = new Uint8Array([ 0x52, 0x49, 0x46, 0x46 ]);
        const encoded = adapter.transformValueToDB(bytes, 'Blob', kNext);
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        // Subarray views with a non-zero byteOffset must preserve only the view slice.
        const backing = new Uint8Array([ 0x00, 0x01, 0x52, 0x49, 0x46, 0x46, 0x99 ]);
        const slice = backing.subarray(2, 6);
        const encodedSlice = adapter.transformValueToDB(slice, 'Blob', kNext);
        expect(Buffer.isBuffer(encodedSlice)).toBe(true);
        expect(Array.from(encodedSlice as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        const buffer = Buffer.from([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(adapter.transformValueToDB(buffer, 'Blob', kNext)).toBe(buffer);

        expect(() => adapter.transformValueToDB('not-a-blob', 'Blob', kNext)).toThrow();
    });

    it('should decode Buffer and Uint8Array values from the database', () => {
        expect(adapter.transformValueFromDB(null, 'Blob', kNext)).toBeNull();
        expect(adapter.transformValueFromDB(undefined, 'Blob', kNext)).toBeUndefined();

        const buffer = Buffer.from([ 0x52, 0x49, 0x46, 0x46 ]);
        expect(adapter.transformValueFromDB(buffer, 'Blob', kNext)).toBe(buffer);

        const bytes = new Uint8Array([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(adapter.transformValueFromDB(bytes, 'Blob', kNext)).toBe(bytes);

        expect(() => adapter.transformValueFromDB('not-a-blob', 'Blob', kNext)).toThrow();
    });
});
