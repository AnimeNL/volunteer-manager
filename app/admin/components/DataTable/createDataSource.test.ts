// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { generateHashedDataSourceId } from './createDataSource';

describe('generateHashedDataSourceId', () => {
    beforeEach(() => {
        vi.stubEnv('SOURCE_COMMIT', 'mock-build-hash');
        vi.stubEnv('APP_SERVER_ACTION_SALT', 'mock-salt');
    });

    it('should be sensitive to the given dataSourceId', () => {
        const hash1 = generateHashedDataSourceId('datasource-1');
        const hash2 = generateHashedDataSourceId('datasource-2');
        expect(hash1).not.toBe(hash2);
    });

    it('should be sensitive to the environments build hash', () => {
        const hash1 = generateHashedDataSourceId('datasource-1');
        vi.stubEnv('SOURCE_COMMIT', 'different-build-hash');
        const hash2 = generateHashedDataSourceId('datasource-1');
        expect(hash1).not.toBe(hash2);
    });

    it('should be sensitive to the environments server action salt', () => {
        const hash1 = generateHashedDataSourceId('datasource-1');
        vi.stubEnv('APP_SERVER_ACTION_SALT', 'different-salt');
        const hash2 = generateHashedDataSourceId('datasource-1');
        expect(hash1).not.toBe(hash2);
    });

    it('should handle missing environment variables safely', () => {
        vi.stubEnv('SOURCE_COMMIT', undefined);
        vi.stubEnv('APP_SERVER_ACTION_SALT', undefined);
        expect(() => generateHashedDataSourceId('datasource-1')).not.toThrow();

        const hash1 = generateHashedDataSourceId('datasource-1');
        const hash2 = generateHashedDataSourceId('datasource-2');
        expect(hash1).not.toBe(hash2);
    });
});
