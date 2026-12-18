// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { MockQueryRunner, Table } from 'ts-sql-query';

import { BlobType } from './BlobTypeAdapter';
import { DBConnection } from './Connection';

describe('BlobType', () => {
    function createHarness() {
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
            val = this.optionalColumn('val', BlobType);
            constructor() { super('test'); }
        }();

        return {
            async encode(value: Uint8Array<ArrayBuffer> | null) {
                await conn.insertInto(tTest).set({ val: value }).executeInsert();
                return capturedParam;
            },
            async decode(value: unknown) {
                mockRow = { val: value };
                const row = await conn.selectFrom(tTest).select({ val: tTest.val })
                    .executeSelectOne();
                return row.val;
            },
        };
    }

    it('should encode Uint8Array values as Node Buffers for MariaDB', async () => {
        const harness = createHarness();
        expect(await harness.encode(null)).toBeNull();

        const bytes = new Uint8Array([ 0x52, 0x49, 0x46, 0x46 ]);
        const encoded = await harness.encode(bytes);
        expect(Buffer.isBuffer(encoded)).toBe(true);
        expect(Array.from(encoded as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        // Subarray views with a non-zero byteOffset must preserve only the view slice.
        const backing = new Uint8Array([ 0x00, 0x01, 0x52, 0x49, 0x46, 0x46, 0x99 ]);
        const slice = backing.subarray(2, 6);
        const encodedSlice = await harness.encode(slice);
        expect(Buffer.isBuffer(encodedSlice)).toBe(true);
        expect(Array.from(encodedSlice as Buffer)).toEqual([ 0x52, 0x49, 0x46, 0x46 ]);

        const buffer = Buffer.from([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(await harness.encode(buffer)).toBe(buffer);

        await expect(harness.encode('not-a-blob' as any)).rejects.toThrow();
    });

    it('should decode Buffer and Uint8Array values from the database', async () => {
        const harness = createHarness();
        expect(await harness.decode(null)).toBeUndefined();

        const buffer = Buffer.from([ 0x52, 0x49, 0x46, 0x46 ]);
        expect(await harness.decode(buffer)).toBe(buffer);

        const bytes = new Uint8Array([ 0x89, 0x50, 0x4e, 0x47 ]);
        expect(await harness.decode(bytes)).toBe(bytes);

        await expect(harness.decode('not-a-blob')).rejects.toThrow();
    });
});
