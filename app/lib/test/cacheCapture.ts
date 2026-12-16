// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import * as InvalidateCache from '@lib/cache/invalidateCache';

/**
 * Spies on `invalidateCache` calls without replacing the `@lib/cache` module.
 */
export function spyOnInvalidateCache() {
    return vi.spyOn(InvalidateCache, 'invalidateCache').mockImplementation(() => {});
}
