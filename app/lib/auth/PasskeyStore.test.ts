// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { deleteUserPasskey, updatePasskeyCounter } from './PasskeyStore';
import { useMockConnection } from '@lib/database/ConnectionMock';

describe('PasskeyStore', () => {
    const mockConnection = useMockConnection();

    it('enforces a monotonic counter guard when updating passkey usage', async () => {
        mockConnection.expect('update', (query, params) => {
            expect(query).toContain('update users_passkeys');
            expect(query).toContain('credential_last_used');
            expect(query).toMatch(/counter\s*<=\s*\?/);
            expect(params).toEqual([ 12n, 42, 7, 12n ]);
            return 1;
        });

        await updatePasskeyCounter(42, 7, 12n);
    });

    it('deletes only passkeys owned by the given user and reports affected rows', async () => {
        mockConnection.expect('delete', (query, params) => {
            expect(query).toContain('delete from users_passkeys');
            expect(query).toContain('user_id');
            expect(query).toContain('user_passkey_id');
            expect(params).toEqual([ 42, 7 ]);
            return 1;
        });

        await expect(deleteUserPasskey(42, 7)).resolves.toBe(true);

        mockConnection.expect('delete', (_query, params) => {
            expect(params).toEqual([ 99, 7 ]);
            return 0;
        });

        await expect(deleteUserPasskey(99, 7)).resolves.toBe(false);
    });
});
