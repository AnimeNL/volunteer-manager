// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { CspNonceProvider } from './CspNonceProvider';

describe('CspNonceProvider', () => {
    const originalWindow = globalThis.window;
    const originalNonce = globalThis.__webpack_nonce__;

    beforeEach(() => {
        (globalThis as Record<string, unknown>).window = {};
        globalThis.__webpack_nonce__ = undefined;
    });

    afterEach(() => {
        (globalThis as Record<string, unknown>).window = originalWindow;
        globalThis.__webpack_nonce__ = originalNonce;
    });

    it('records the initial document CSP nonce on globalThis.__webpack_nonce__', () => {
        CspNonceProvider({ nonce: 'initialNonce==' });
        expect(globalThis.__webpack_nonce__).toBe('initialNonce==');
    });

    it('preserves the initial document nonce across subsequent re-renders with a new nonce', () => {
        CspNonceProvider({ nonce: 'initialNonce==' });
        CspNonceProvider({ nonce: 'refreshedNonce==' });

        expect(globalThis.__webpack_nonce__).toBe('initialNonce==');
    });
});
