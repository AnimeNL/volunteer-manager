// Copyright 2026 Peter Beverloo & AnimeCon. All rights reserved.
// Use of this source code is governed by a MIT license that can be found in the LICENSE file.

import type { User } from '@lib/auth/User';
import * as AuthContext from '@lib/auth/AuthenticationContext';
import { buildAuthenticationContext } from '@lib/auth/AuthenticationTestHelpers';

/**
 * Spies on `getAuthenticationContext` so Server Action tests return a deterministic user without
 * repeating `vi.mock('@lib/auth', ...)` boilerplate.
 */
export function spyOnAuthUser(user?: Partial<User>) {
    const context = buildAuthenticationContext({
        user: {
            id: 42,
            firstName: 'Sara',
            lastName: 'Visser',
            name: 'Sara Visser',
            nameOrFirstName: 'Sara',
            username: 'sara@animecon.nl',
            ...user,
        },
    });

    return vi.spyOn(AuthContext, 'getAuthenticationContext').mockResolvedValue(context);
}
