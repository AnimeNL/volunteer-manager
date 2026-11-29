// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import { getRelativeNavigationPath } from './navigationTypes';

describe('navigationTypes', () => {
    describe('getRelativeNavigationPath', () => {
        it('resolves exact, trailing-slash, and descendant event paths', () => {
            expect(getRelativeNavigationPath('/schedule2/2026', '2026')).toEqual('');
            expect(getRelativeNavigationPath('/schedule2/2026/', '2026')).toEqual('');
            expect(getRelativeNavigationPath('/schedule2/2026/schedule', '2026'))
                .toEqual('/schedule');
        });

        it('does not match slugs that share a prefix without a segment boundary', () => {
            expect(getRelativeNavigationPath('/schedule2/2026-winter/schedule', '2026'))
                .toEqual('');
            expect(getRelativeNavigationPath('/schedule2/2025/schedule', '2026')).toEqual('');
        });
    });
});
